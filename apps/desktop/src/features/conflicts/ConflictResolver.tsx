import {
  aiCapabilities,
  type Block,
  type ConflictBlock,
  normalizePicks,
  type ConflictPick as Pick,
  pairSides,
  parseConflicts,
  type RepoState,
  type ConflictSide as Side,
  serializeResolution,
} from '@bayon/core';
import {
  Badge,
  Button,
  Checkbox,
  cn,
  Dialog,
  DialogSurface,
  Hint,
  Kbd,
  Logo,
  Separator,
  Spinner,
  Stepper,
} from '@bayon/design-system';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Check, GitMerge, Pencil, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Group, Panel, useDefaultLayout } from 'react-resizable-panels';
import { toast } from 'sonner';
import { confirmDialog } from '@/components/confirm';
import { FileLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';
import { ResizeSeparator } from '@/components/ResizeSeparator';
import { ipc } from '@/core/ipc';
import { AiText } from '@/features/ai/AiText';
import { getAiProvider, useAiReady } from '@/features/ai/client';
import { PaneCloseButton } from '@/features/diff/DiffViewChrome';
import { LINE_H } from '@/features/diff/render/diffRow';
import { highlightedLineHtml, lineBg } from '@/features/diff/render/diffShared';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';
import { codeWhitespaceHtml } from '@/shared/codeWhitespace';
import {
  commentStates,
  embeddedLanguages,
  isDesktop,
  PREFIX_CHAR_WINDOW,
  runsFor,
} from '@/shared/highlight';
import { useDesktopHighlight } from '@/shared/rustHighlight';
import { useFileLanguage } from '@/shared/useFileLanguage';
import { basename, isMac, modKey } from '@/shared/utils';
import { externalConflictState } from './externalConflict';

const EMPTY_SIDE = -1;
const VIRTUAL_THRESHOLD = 1500;
/** Code lines share the diff's single line-height source; conflict rows sit a touch
 * taller to host the per-line pick control. */
const TEXT_ROW_HEIGHT = LINE_H;
const CONFLICT_ROW_HEIGHT = LINE_H + 4;

type PaneRow =
  | { kind: 'text'; block: number; text: string; li: number }
  | { kind: 'header'; block: number }
  | {
      kind: 'conflict';
      block: number;
      /** Index into `block.current`, or null where Current has no line on this row. */
      a: number | null;
      /** Index into `block.incoming`, or null where Incoming has no line on this row. */
      b: number | null;
      first: boolean;
      last: boolean;
    };

type ConflictPaneRow = Extract<PaneRow, { kind: 'conflict' }>;

interface SideStart {
  a: number;
  b: number;
}

type OutputRow =
  | { kind: 'text'; text: string; key: string; lineNo: number }
  | { kind: 'unresolved'; block: number; text: string; first: boolean; key: string; lineNo: number }
  | {
      kind: 'pick';
      side: Side;
      text: string;
      block: number;
      first: boolean;
      key: string;
      lineNo: number;
    }
  | { kind: 'edited'; text: string; block: number; first: boolean; key: string; lineNo: number }
  | { kind: 'deleted'; block: number; side: Side | null; key: string }
  | { kind: 'editor'; block: number; key: string };

type BlockState = 'unresolved' | 'resolved' | 'edited';

const MARKER_LINE = /^<{7}(?: |\r?$)/m;

function unresolvedPreview(block: ConflictBlock): string[] {
  if (block.base && block.base.length > 0) return block.base;
  if (block.current.length > 0) return block.current;
  return [''];
}

function stripCr(line: string): string {
  return line.replace(/\r$/, '');
}

function blockUsesCrlf(block: ConflictBlock): boolean {
  return block.markers.open.endsWith('\r');
}

function editSaveLines(edit: string, crlf: boolean): string[] {
  if (edit === '') return [];
  const lines = edit.split('\n').map(stripCr);
  return crlf ? lines.map((line) => `${line}\r`) : lines;
}

function buildPaneRows(blocks: Block[] | null): {
  rows: PaneRow[];
  blockStart: Map<number, number>;
  lineStart: Map<number, SideStart>;
  lastLine: number;
} {
  const rows: PaneRow[] = [];
  const blockStart = new Map<number, number>();
  const lineStart = new Map<number, SideStart>();
  let a = 1;
  let b = 1;
  (blocks ?? []).forEach((blk, block) => {
    blockStart.set(block, rows.length);
    lineStart.set(block, { a, b });
    if (blk.kind === 'text') {
      blk.lines.forEach((text, li) => rows.push({ kind: 'text', block, text, li }));
      a += blk.lines.length;
      b += blk.lines.length;
      return;
    }
    rows.push({ kind: 'header', block });
    const pairs = pairSides(blk.current, blk.incoming);
    // Both sides empty still needs one row to host the "deletes this section" control.
    if (pairs.length === 0) pairs.push({ a: null, b: null });
    pairs.forEach((pair, li) =>
      rows.push({
        kind: 'conflict',
        block,
        a: pair.a,
        b: pair.b,
        first: li === 0,
        last: li === pairs.length - 1,
      }),
    );
    a += blk.current.length;
    b += blk.incoming.length;
  });
  return { rows, blockStart, lineStart, lastLine: Math.max(a, b) };
}

function gutterWidth(lastLine: number): number {
  return Math.max(36, String(lastLine).length * 7 + 14);
}

/** One rendered code line. `html` comes from highlight.js, which escapes its input. */
function CodeText({
  html,
  className,
  epoch = 0,
}: {
  html: string;
  className?: string;
  epoch?: number;
}) {
  const showWhitespace = useUi((s) => s.showWhitespace);
  return (
    <pre
      data-hl={epoch}
      style={{ tabSize: 4 }}
      className={cn(
        'min-w-0 flex-1 select-text whitespace-pre-wrap break-words font-mono text-xs leading-5',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: codeWhitespaceHtml(html, showWhitespace) || ' ' }}
    />
  );
}

function LineNo({ n }: { n: number | null }) {
  return (
    <span
      data-line-no
      style={{ width: 'var(--gutter)' }}
      className="shrink-0 select-none pr-2 text-right font-mono text-[10px] leading-5 text-faint tabular-nums"
    >
      {n ?? ''}
    </span>
  );
}

function useOffsetTop(ref: React.RefObject<HTMLDivElement>): number {
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setOffset((prev) => (prev === el.offsetTop ? prev : el.offsetTop));
  });
  return offset;
}

function sideLabel(block: ConflictBlock, side: Side, headBranch: string | null): string {
  const raw = side === 'current' ? block.currentLabel : block.incomingLabel;
  if (side === 'current' && (raw === 'HEAD' || raw === '') && headBranch) return headBranch;
  return raw || (side === 'current' ? 'Current' : 'Incoming');
}

function sideHint(state: RepoState | undefined, side: Side): string {
  switch (state) {
    case 'rebase':
      return side === 'current'
        ? 'The branch you are rebasing onto. Git calls this side HEAD while a rebase runs.'
        : 'Your commit, being replayed on top of it.';
    case 'cherrypick':
      return side === 'current' ? 'Your branch as it is now.' : 'The commit being cherry-picked.';
    case 'revert':
      return side === 'current' ? 'Your branch as it is now.' : 'What the revert wants to undo.';
    default:
      return side === 'current' ? 'The branch you are on (HEAD).' : 'The branch being merged in.';
  }
}

function finishHint(state: RepoState | undefined): string {
  switch (state) {
    case 'rebase':
      return 'Continue the rebase from the toolbar to finish.';
    case 'cherrypick':
      return 'Continue the cherry-pick from the toolbar to finish.';
    case 'revert':
      return 'Continue the revert from the toolbar to finish.';
    default:
      return 'Commit to finish the merge.';
  }
}

export function ConflictResolver({
  file,
  onResolved,
}: {
  file: string;
  onResolved: () => Promise<void>;
}) {
  const repo = useRepo((s) => s.repo);
  const conflicts = useRepo((s) => s.conflicts);
  const statusVersion = useRepo((s) => s.statusVersion);
  const openConflict = useUi((s) => s.openConflict);
  const useWord = useUi((s) => s.wordDiff);
  const overlayRef = useRef<HTMLDivElement>(null!);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [picks, setPicks] = useState<Map<number, Pick[]>>(new Map());
  const [manualText, setManualText] = useState<string | null>(null);
  const [activeConflict, setActiveConflict] = useState(0);
  const [saving, setSaving] = useState(false);
  const [externalState, setExternalState] = useState<'changed' | 'resolved' | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const sourceContent = useRef<string | null>(null);
  const reloadRequested = useRef(false);
  const draftRef = useRef(false);
  const [aiText, setAiText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const aiReady = useAiReady();
  const aiRunRef = useRef(0);
  const [blockEdits, setBlockEdits] = useState<Map<number, string>>(new Map());
  const [editingBlock, setEditingBlock] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  draftRef.current =
    manualText !== null || picks.size > 0 || blockEdits.size > 0 || editingBlock !== null;
  const [lastTouched, setLastTouched] = useState<number | null>(null);
  const editSessionRef = useRef<{
    block: number;
    before: string | undefined;
    focused: boolean;
    caretLine: number;
  } | null>(null);
  const blockRefs = useRef(new Map<number, HTMLDivElement>());
  const outputBlockRefs = useRef(new Map<number, HTMLDivElement>());
  const topScrollRef = useRef<HTMLDivElement>(null!);
  const topListRef = useRef<HTMLDivElement>(null!);
  const outputScrollRef = useRef<HTMLDivElement>(null!);
  const outputListRef = useRef<HTMLDivElement>(null!);
  const splitLayout = useDefaultLayout({
    id: 'angkorgit-conflict-v2',
    storage: localStorage,
    onlySaveAfterUserInteractions: true,
  });

  const path = repo?.path ?? '';
  const repoState = repo?.state;

  useEffect(() => {
    let cancelled = false;
    // Each status refresh can include a worktree write without an index change.
    if (statusVersion !== useRepo.getState().statusVersion) return;
    const forceReload = reloadVersion > 0 && reloadRequested.current;
    if (!conflicts.includes(file)) {
      setReadError(null);
      setExternalState('resolved');
      return;
    }
    void ipc
      .conflictRead(path, file)
      .then((cf) => {
        if (cancelled) return;
        const update = externalConflictState(
          sourceContent.current,
          cf.content,
          useRepo.getState().conflicts.includes(file),
          draftRef.current && !forceReload,
        );
        setReadError(null);
        if (update === 'resolved' || update === 'changed') {
          setExternalState(update);
          return;
        }
        setExternalState(null);
        if (update === 'unchanged' && !forceReload) return;
        reloadRequested.current = false;
        sourceContent.current = cf.content;
        setBlocks(parseConflicts(cf.content));
        setPicks(new Map());
        setManualText(null);
        setBlockEdits(new Map());
        editSessionRef.current = null;
        setEditingBlock(null);
        setEditDraft('');
        setActiveConflict(0);
        aiRunRef.current += 1;
        setAiBusy(false);
        setAiText(null);
      })
      .catch((error) => {
        if (cancelled) return;
        if (sourceContent.current !== null) {
          setExternalState('changed');
          setReadError(
            `Could not reload ${file}: ${(error as { message?: string }).message ?? error}`,
          );
          return;
        }
        toast.error(`Could not read ${file}: ${(error as { message?: string }).message ?? error}`);
        openConflict(null);
      });
    return () => {
      cancelled = true;
    };
  }, [path, file, openConflict, conflicts, statusVersion, reloadVersion]);

  useEffect(() => {
    const refresh = () => {
      void useRepo
        .getState()
        .refreshStatus()
        .catch(() => undefined);
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const conflictIndices = useMemo(
    () => (blocks ? blocks.flatMap((b, i) => (b.kind === 'conflict' ? [i] : [])) : []),
    [blocks],
  );
  const paneModel = useMemo(() => buildPaneRows(blocks), [blocks]);
  const virtualized = paneModel.rows.length > VIRTUAL_THRESHOLD;
  const outputStarts = useMemo(() => {
    const starts = new Map<number, number>();
    let n = 1;
    (blocks ?? []).forEach((block, index) => {
      starts.set(index, n);
      if (block.kind === 'text') {
        n += block.lines.length;
        return;
      }
      if (editingBlock === index) {
        n += Math.max(1, editDraft === '' ? 0 : editDraft.split('\n').length);
        return;
      }
      const edit = blockEdits.get(index);
      if (edit !== undefined) {
        n += edit === '' ? 0 : edit.split('\n').length;
        return;
      }
      const blockPicks = picks.get(index) ?? [];
      if (blockPicks.length === 0) {
        n += unresolvedPreview(block).length;
        return;
      }
      n += blockPicks.filter((p) => p.line !== EMPTY_SIDE).length;
    });
    return starts;
  }, [blocks, picks, blockEdits, editingBlock, editDraft]);

  const outputModel = useMemo(() => {
    const rows: OutputRow[] = [];
    const blockRow = new Map<number, number>();
    if (!blocks) return { rows, blockRow };
    blocks.forEach((block, index) => {
      const start = outputStarts.get(index) ?? 1;
      if (block.kind === 'text') {
        block.lines.forEach((text, li) =>
          rows.push({ kind: 'text', text, key: `t${index}:${li}`, lineNo: start + li }),
        );
        return;
      }
      blockRow.set(index, rows.length);
      if (editingBlock === index) {
        rows.push({ kind: 'editor', block: index, key: `ed${index}` });
        return;
      }
      const edit = blockEdits.get(index);
      if (edit !== undefined) {
        if (edit === '') {
          rows.push({ kind: 'deleted', block: index, side: null, key: `d${index}` });
          return;
        }
        edit.split('\n').forEach((text, li) =>
          rows.push({
            kind: 'edited',
            text,
            block: index,
            first: li === 0,
            key: `e${index}:${li}`,
            lineNo: start + li,
          }),
        );
        return;
      }
      const blockPicks = picks.get(index) ?? [];
      if (blockPicks.length === 0) {
        unresolvedPreview(block).forEach((text, li) =>
          rows.push({
            kind: 'unresolved',
            block: index,
            text,
            first: li === 0,
            key: `u${index}:${li}`,
            lineNo: start + li,
          }),
        );
        return;
      }
      const kept = blockPicks.filter((p) => p.line !== EMPTY_SIDE);
      if (kept.length === 0) {
        rows.push({
          kind: 'deleted',
          block: index,
          side: blockPicks[0]?.side ?? null,
          key: `d${index}`,
        });
        return;
      }
      kept.forEach((p, pi) =>
        rows.push({
          kind: 'pick',
          side: p.side,
          text: (p.side === 'current' ? block.current : block.incoming)[p.line],
          block: index,
          first: pi === 0,
          key: `p${index}:${pi}`,
          lineNo: start + pi,
        }),
      );
    });
    return { rows, blockRow };
  }, [blocks, outputStarts, picks, blockEdits, editingBlock]);

  const sideTexts = useMemo(() => {
    const a: string[] = [];
    const b: string[] = [];
    for (const block of blocks ?? []) {
      if (block.kind === 'text') {
        a.push(...block.lines);
        b.push(...block.lines);
      } else {
        a.push(...block.current);
        b.push(...block.incoming);
      }
    }
    return { a, b };
  }, [blocks]);
  const language = useFileLanguage(file, sideTexts.a[0]);
  const incomingLanguage = useFileLanguage(file, sideTexts.b[0]);

  /**
   * Block comments run across lines, so each side of the file needs its own walk:
   * A replays the text blocks plus `current`, B the text blocks plus `incoming`.
   * Indices line up with `paneModel.lineStart`, which counts the same way.
   * The desktop app classifies those lines in Rust instead of walking them here.
   */
  const sideComments = useMemo(() => {
    if (isDesktop()) return { a: [] as boolean[], b: [] as boolean[] };
    return {
      a: commentStates(sideTexts.a, language),
      b: commentStates(sideTexts.b, incomingLanguage),
    };
  }, [sideTexts, language, incomingLanguage]);

  const outputTexts = useMemo(
    () => outputModel.rows.map((row) => ('text' in row ? row.text : '')),
    [outputModel],
  );
  const outputLanguage = useFileLanguage(file, outputTexts[0]);

  const sideLanguages = {
    a: embeddedLanguages(sideTexts.a, language),
    b: embeddedLanguages(sideTexts.b, incomingLanguage),
  };
  const outputLanguages = embeddedLanguages(outputTexts, outputLanguage);

  const outputComments = useMemo(
    () => (isDesktop() ? [] : commentStates(outputTexts, outputLanguage)),
    [outputTexts, outputLanguage],
  );

  const rustALines = useMemo(
    () =>
      isDesktop()
        ? sideTexts.a.map((text) => ({ key: {}, text, language, kind: 'context' }))
        : null,
    [sideTexts, language],
  );
  const rustBLines = useMemo(
    () =>
      isDesktop()
        ? sideTexts.b.map((text) => ({
            key: {},
            text,
            language: incomingLanguage,
            kind: 'context',
          }))
        : null,
    [sideTexts, incomingLanguage],
  );
  const rustOutLines = useMemo(
    () =>
      isDesktop()
        ? outputTexts.map((text) => ({ key: {}, text, language: outputLanguage, kind: 'context' }))
        : null,
    [outputTexts, outputLanguage],
  );
  const rustAVisible = useMemo(() => rustALines?.map((_, index) => index) ?? [], [rustALines]);
  const rustBVisible = useMemo(() => rustBLines?.map((_, index) => index) ?? [], [rustBLines]);
  const rustOutVisible = useMemo(
    () => rustOutLines?.map((_, index) => index) ?? [],
    [rustOutLines],
  );
  const rustAEpoch = useDesktopHighlight(rustALines, PREFIX_CHAR_WINDOW, rustAVisible);
  const rustBEpoch = useDesktopHighlight(rustBLines, PREFIX_CHAR_WINDOW, rustBVisible);
  const rustOutEpoch = useDesktopHighlight(rustOutLines, PREFIX_CHAR_WINDOW, rustOutVisible);
  const colorEpoch = rustAEpoch + rustBEpoch + rustOutEpoch;

  const topMargin = useOffsetTop(topListRef);
  const outputMargin = useOffsetTop(outputListRef);

  const topVirtualizer = useVirtualizer({
    count: paneModel.rows.length,
    getScrollElement: () => topScrollRef.current,
    estimateSize: (index) =>
      paneModel.rows[index].kind === 'text' ? TEXT_ROW_HEIGHT : CONFLICT_ROW_HEIGHT,
    overscan: 20,
    scrollMargin: topMargin,
    enabled: virtualized,
  });

  const outputVirtualizer = useVirtualizer({
    count: outputModel.rows.length,
    getScrollElement: () => outputScrollRef.current,
    estimateSize: (index) => (outputModel.rows[index].kind === 'editor' ? 240 : TEXT_ROW_HEIGHT),
    getItemKey: (index) => outputModel.rows[index].key,
    overscan: 20,
    scrollMargin: outputMargin,
    enabled: virtualized,
  });
  const total = conflictIndices.length;
  const resolvedCount = conflictIndices.filter(
    (i) => (picks.get(i)?.length ?? 0) > 0 || blockEdits.has(i),
  ).length;
  const hasProgress =
    manualText !== null || blockEdits.size > 0 || resolvedCount > 0 || editingBlock !== null;

  const firstConflict = blocks?.find((b): b is ConflictBlock => b.kind === 'conflict');
  const headBranch = repo?.headBranch ?? null;
  const currentLabel = firstConflict ? sideLabel(firstConflict, 'current', headBranch) : 'Current';
  const incomingLabel = firstConflict
    ? sideLabel(firstConflict, 'incoming', headBranch)
    : 'Incoming';
  const fileIndex = conflicts.indexOf(file);

  const pickedLines = (block: ConflictBlock, blockPicks: Pick[]): string[] =>
    blockPicks
      .filter((p) => p.line !== EMPTY_SIDE)
      .map((p) => (p.side === 'current' ? block.current : block.incoming)[p.line]);

  const buildResult = (): string => {
    if (!blocks) return '';
    const manualEdits = new Map<number, string[]>();
    const resolved = blocks.map((b, i) => {
      if (b.kind !== 'conflict') return b;
      const edit = blockEdits.get(i);
      const blockPicks = picks.get(i) ?? [];
      if (edit === undefined && blockPicks.length === 0) return b;
      manualEdits.set(
        i,
        edit !== undefined ? editSaveLines(edit, blockUsesCrlf(b)) : pickedLines(b, blockPicks),
      );
      return { ...b, resolution: 'manual' as const };
    });
    return serializeResolution(resolved, manualEdits);
  };

  const manualHasMarkers = manualText !== null && MARKER_LINE.test(manualText);
  const blockEditsHaveMarkers = [...blockEdits.values()].some((t) => MARKER_LINE.test(t));
  const canSave =
    externalState === null &&
    sourceContent.current !== null &&
    (manualText !== null
      ? !manualHasMarkers
      : blocks !== null && resolvedCount === total && !blockEditsHaveMarkers);

  const reloadExternal = async () => {
    if (
      draftRef.current &&
      !(await confirmDialog({
        title: 'Reload the external changes?',
        description:
          'Your picks and hand edits will be discarded. The file on disk will not be changed.',
        path: file,
        confirmLabel: 'Reload file',
        destructive: true,
      }))
    )
      return;
    reloadRequested.current = true;
    setReloadVersion((version) => version + 1);
  };

  const simulateExternal = async (action: 'edit' | 'clear' | 'resolve') => {
    const demo = await import('@/core/demo');
    demo.demoExternalConflictChange(file, action);
    await useRepo.getState().refreshStatus();
  };

  const guardEdits = async (blockIndex?: number): Promise<boolean> => {
    const replaceManual = manualText !== null;
    const replaceBlocks =
      blockIndex === undefined ? blockEdits.size > 0 : blockEdits.has(blockIndex);
    if (!replaceManual && !replaceBlocks) return true;
    const ok = await confirmDialog({
      title: 'Replace hand edits?',
      description: replaceManual
        ? 'Your hand-written result (and any hand-edited conflicts) will be replaced by the resolution built from the checkboxes.'
        : blockIndex === undefined
          ? 'Hand-edited conflict results will be replaced by the lines you pick.'
          : "This conflict's hand-edited result will be replaced by the lines you pick.",
      confirmLabel: 'Replace',
      destructive: true,
    });
    if (!ok) return false;
    if (replaceManual) setManualText(null);
    if (replaceBlocks) {
      if (blockIndex === undefined) setBlockEdits(new Map());
      else
        setBlockEdits((prev) => {
          const next = new Map(prev);
          next.delete(blockIndex);
          return next;
        });
    }
    return true;
  };

  const confirmLeave = async (): Promise<boolean> => {
    if (!hasProgress) return true;
    return confirmDialog({
      title:
        externalState === 'resolved'
          ? 'Close this externally resolved file?'
          : 'Leave this file unresolved?',
      description:
        'Nothing is written until you mark the file resolved. The lines you picked and edited here will be lost.',
      path: file,
      confirmLabel: 'Leave',
      destructive: true,
    });
  };

  const requestClose = async () => {
    if (await confirmLeave()) openConflict(null);
  };

  const switchFile = async (direction: 1 | -1) => {
    if (conflicts.length < 2 || fileIndex < 0) return;
    const next = conflicts[(fileIndex + direction + conflicts.length) % conflicts.length];
    if (await confirmLeave()) openConflict(next);
  };

  const isPicked = (index: number, side: Side, line: number) =>
    (picks.get(index) ?? []).some((p) => p.side === side && p.line === line);

  const touch = (index: number) => {
    const at = conflictIndices.indexOf(index);
    if (at >= 0) setActiveConflict(at);
    setLastTouched(index);
  };

  const toggleLine = async (index: number, side: Side, line: number) => {
    if (!(await guardEdits(index))) return;
    setPicks((prev) => {
      const next = new Map(prev);
      const blockPicks = [...(next.get(index) ?? [])];
      const at = blockPicks.findIndex((p) => p.side === side && p.line === line);
      if (at >= 0) blockPicks.splice(at, 1);
      else blockPicks.push({ side, line });
      next.set(index, normalizePicks(blockPicks));
      return next;
    });
    touch(index);
  };

  const sideFullyPicked = (index: number, side: Side): boolean => {
    if (!blocks) return false;
    const block = blocks[index] as ConflictBlock;
    const lines = side === 'current' ? block.current : block.incoming;
    const blockPicks = picks.get(index) ?? [];
    if (lines.length === 0) return blockPicks.some((p) => p.side === side && p.line === EMPTY_SIDE);
    return lines.every((_, li) => blockPicks.some((p) => p.side === side && p.line === li));
  };

  const sidePartlyPicked = (index: number, side: Side): boolean =>
    (picks.get(index) ?? []).some((p) => p.side === side);

  const allOfSidePicked = (side: Side): boolean =>
    total > 0 && conflictIndices.every((i) => sideFullyPicked(i, side));

  const blockState = (index: number): BlockState =>
    blockEdits.has(index)
      ? 'edited'
      : (picks.get(index)?.length ?? 0) > 0
        ? 'resolved'
        : 'unresolved';

  const toggleBlockSide = async (index: number, side: Side) => {
    if (!blocks || !(await guardEdits(index))) return;
    const block = blocks[index] as ConflictBlock;
    const lines = side === 'current' ? block.current : block.incoming;
    const takeAll = !sideFullyPicked(index, side);
    setPicks((prev) => {
      const next = new Map(prev);
      const blockPicks = [...(next.get(index) ?? [])].filter((p) => p.side !== side);
      if (takeAll) {
        if (lines.length === 0) blockPicks.push({ side, line: EMPTY_SIDE });
        else lines.forEach((_, li) => blockPicks.push({ side, line: li }));
      }
      next.set(index, normalizePicks(blockPicks));
      return next;
    });
    touch(index);
  };

  const togglePaneSide = async (side: Side) => {
    if (!blocks || !(await guardEdits())) return;
    const takeAll = !allOfSidePicked(side);
    setPicks((prev) => {
      const next = new Map(prev);
      for (const i of conflictIndices) {
        const block = blocks[i] as ConflictBlock;
        const lines = side === 'current' ? block.current : block.incoming;
        let blockPicks = [...(next.get(i) ?? [])];
        blockPicks = blockPicks.filter((p) => p.side !== side);
        if (takeAll) {
          if (lines.length === 0) blockPicks.push({ side, line: EMPTY_SIDE });
          else lines.forEach((_, li) => blockPicks.push({ side, line: li }));
        }
        next.set(i, normalizePicks(blockPicks));
      }
      return next;
    });
  };

  const reset = async () => {
    if (!(await guardEdits())) return;
    setPicks(new Map());
    editSessionRef.current = null;
    setEditingBlock(null);
  };

  const discardManual = async () => {
    const ok = await confirmDialog({
      title: 'Discard the hand-written result?',
      description: 'The result goes back to the lines picked from Current and Incoming.',
      confirmLabel: 'Discard',
      destructive: true,
    });
    if (ok) setManualText(null);
  };

  const lineFromEvent = (e: React.MouseEvent): number => {
    const row = (e.target as HTMLElement).closest('[data-line]');
    const value = row?.getAttribute('data-line');
    return value ? Number(value) : 0;
  };

  const startEdit = (index: number, caretLine = 0) => {
    if (!blocks) return;
    const block = blocks[index] as ConflictBlock;
    const edit = blockEdits.get(index);
    const blockPicks = picks.get(index) ?? [];
    const initial =
      edit !== undefined
        ? edit
        : blockPicks.length > 0
          ? pickedLines(block, blockPicks).map(stripCr).join('\n')
          : [...block.current, ...block.incoming].map(stripCr).join('\n');
    editSessionRef.current = { block: index, before: edit, focused: false, caretLine };
    setEditDraft(initial);
    setEditingBlock(index);
    const at = conflictIndices.indexOf(index);
    if (at >= 0) setActiveConflict(at);
    scrollTopToBlock(index);
  };

  const closeEditor = (revert: boolean) => {
    const session = editSessionRef.current;
    if (!session) return;
    if (revert) {
      setBlockEdits((prev) => {
        const next = new Map(prev);
        if (session.before === undefined) next.delete(session.block);
        else next.set(session.block, session.before);
        return next;
      });
    }
    editSessionRef.current = null;
    setEditingBlock(null);
  };

  const revertEdit = async (index: number) => {
    const ok = await confirmDialog({
      title: 'Discard hand-edited result?',
      description:
        'This conflict goes back to the lines picked from Current and Incoming, or to unresolved.',
      confirmLabel: 'Discard',
      destructive: true,
    });
    if (!ok) return;
    setBlockEdits((prev) => {
      const next = new Map(prev);
      next.delete(index);
      return next;
    });
  };

  const registerOutputBlock = (index: number) => (el: HTMLDivElement | null) => {
    if (el) outputBlockRefs.current.set(index, el);
    else outputBlockRefs.current.delete(index);
  };

  const registerBlock = (index: number) => (el: HTMLDivElement | null) => {
    if (el) blockRefs.current.set(index, el);
    else blockRefs.current.delete(index);
  };

  const scrollBehavior = () =>
    (useSettings.getState().reduceMotion ? 'auto' : 'smooth') as ScrollBehavior;

  const scrollOutputToBlock = (block: number) => {
    if (manualText !== null) return;
    if (virtualized) {
      const row = outputModel.blockRow.get(block);
      if (row !== undefined) outputVirtualizer.scrollToIndex(row, { align: 'center' });
    } else {
      outputBlockRefs.current
        .get(block)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    }
  };

  const scrollTopToBlock = (blockIndex: number) => {
    if (virtualized) {
      topVirtualizer.scrollToIndex(paneModel.blockStart.get(blockIndex) ?? 0, { align: 'center' });
    } else {
      blockRefs.current
        .get(blockIndex)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    }
  };

  useEffect(() => {
    if (lastTouched === null) return;
    scrollOutputToBlock(lastTouched);
    setLastTouched(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastTouched]);

  useEffect(() => {
    if (!blocks || conflictIndices.length === 0) return;
    const id = requestAnimationFrame(() => {
      scrollTopToBlock(conflictIndices[0]);
      scrollOutputToBlock(conflictIndices[0]);
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks]);

  const jump = (direction: 1 | -1) => {
    if (total === 0) return;
    const next = (activeConflict + direction + total) % total;
    setActiveConflict(next);
    const blockIndex = conflictIndices[next];
    scrollTopToBlock(blockIndex);
    scrollOutputToBlock(blockIndex);
  };

  const explain = async (current: string, incoming: string) => {
    if (!aiReady) return;
    const run = ++aiRunRef.current;
    const stillRunning = () => aiRunRef.current === run;
    setAiBusy(true);
    try {
      const text = await aiCapabilities.explainConflict(getAiProvider(), file, current, incoming);
      if (stillRunning()) setAiText(text);
    } catch (error) {
      if (stillRunning()) {
        toast.error(
          `AI request failed: ${(error as { message?: string } | null)?.message ?? String(error)}`,
        );
      }
    } finally {
      if (stillRunning()) setAiBusy(false);
    }
  };

  const stopExplain = () => {
    aiRunRef.current += 1;
    setAiBusy(false);
  };

  const save = async () => {
    const expectedContent = sourceContent.current;
    if (!canSave || saving || expectedContent === null) return;
    setSaving(true);
    try {
      const list = useRepo.getState().conflicts;
      const at = list.indexOf(file);
      const remaining = [...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))].filter(
        (f) => f !== file,
      );
      await ipc.conflictResolve(path, file, manualText ?? buildResult(), expectedContent);
      await onResolved();
      const stillConflicted = useRepo.getState().conflicts;
      const nextFiles = remaining.filter((candidate) => stillConflicted.includes(candidate));
      nextFiles.push(
        ...stillConflicted.filter(
          (candidate) => candidate !== file && !nextFiles.includes(candidate),
        ),
      );
      if (nextFiles.length > 0) {
        toast.success(`${basename(file)} resolved`, {
          description: `${nextFiles.length} more ${nextFiles.length === 1 ? 'file' : 'files'} to resolve`,
        });
        openConflict(nextFiles[0]);
      } else {
        toast.success(`${basename(file)} resolved`, {
          description: `All conflicts resolved. ${finishHint(repoState)}`,
        });
        openConflict(null);
      }
    } catch (error) {
      toast.error(`Save failed: ${(error as { message?: string }).message ?? error}`);
      await useRepo
        .getState()
        .refreshStatus()
        .catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    const target = e.target as HTMLElement;
    const editable =
      target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable;
    if (mod && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      void save();
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.stopPropagation();
      return;
    }
    if (editable) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      jump(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    // Left/right take the pane on that side, the way VS Code names the commands
    // "Toggle Current Conflict from Left / from Right".
    if (!mod && !e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const index = conflictIndices[activeConflict];
      if (index === undefined) return;
      e.preventDefault();
      void toggleBlockSide(index, e.key === 'ArrowLeft' ? 'current' : 'incoming');
    }
  };

  const renderRevertAction = (index: number) => (
    <span className="absolute right-2 top-0.5 z-10 flex items-center opacity-0 transition-opacity group-hover:opacity-100">
      <Hint label="Discard the hand edit and rebuild from the checkboxes">
        <Button
          variant="ghost"
          size="icon-sm"
          className="h-5 w-5 border border-border bg-surface shadow-soft"
          aria-label="Discard the hand edit for this conflict"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            void revertEdit(index);
          }}
        >
          <RotateCcw className="size-3" />
        </Button>
      </Hint>
    </span>
  );

  const renderDeletedRow = (index: number, side: Side | null) => (
    <div
      className={cn(
        'group relative flex cursor-text items-start gap-2 px-2 transition-shadow hover:ring-1 hover:ring-inset hover:ring-focus-soft',
        side === 'current'
          ? lineBg('deletion')
          : side === 'incoming'
            ? lineBg('addition')
            : 'bg-accent-5',
      )}
      onMouseDown={(e) => {
        e.preventDefault();
        startEdit(index, lineFromEvent(e));
      }}
    >
      <LineNo n={null} />
      {side === null ? (
        <span className="flex w-4 shrink-0 items-center justify-center leading-5">
          <Pencil className="size-3 text-primary" />
        </span>
      ) : (
        <span className="flex w-4 shrink-0 justify-center pt-1.5">
          <span
            className={cn(
              'h-2.5 w-0.5 rounded-pill',
              side === 'current' ? 'bg-diff-del-ink' : 'bg-diff-add-ink',
            )}
          />
        </span>
      )}
      <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-xs italic leading-5 text-faint">
        (section deleted)
      </pre>
      {side === null && renderRevertAction(index)}
    </div>
  );

  const renderBlockEditor = (index: number) => {
    const draftLines = editDraft.split('\n');
    const start = outputStarts.get(index) ?? 1;
    return (
      <div className="flex items-start px-2">
        <div className="flex shrink-0 flex-col" aria-hidden>
          {draftLines.map((_, li) => (
            <div key={li} className="flex items-start gap-2">
              <LineNo n={start + li} />
              <span className="flex w-4 shrink-0 justify-center pt-1.5">
                <span className="h-2.5 w-0.5 rounded-pill bg-primary" />
              </span>
            </div>
          ))}
        </div>
        <textarea
          ref={(el) => {
            const session = editSessionRef.current;
            if (el && session && session.block === index && !session.focused) {
              session.focused = true;
              el.focus();
              const lines = el.value.split('\n');
              const line = Math.min(session.caretLine, lines.length - 1);
              const offset = lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
              el.setSelectionRange(offset, offset);
            }
          }}
          value={editDraft}
          onChange={(e) => {
            setEditDraft(e.target.value);
            setBlockEdits((prev) => new Map(prev).set(index, e.target.value));
          }}
          onBlur={() => {
            if (editSessionRef.current?.block === index) closeEditor(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeEditor(true);
            } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              closeEditor(false);
            }
          }}
          spellCheck={false}
          rows={Math.max(draftLines.length, 1)}
          aria-label="Hand-edited result for this conflict"
          className={cn(
            'ml-2 min-w-0 flex-1 resize-none overflow-hidden bg-transparent px-1 py-0 font-mono text-xs leading-5 text-foreground',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring',
          )}
        />
      </div>
    );
  };

  const renderUnresolvedLine = (index: number, lineNo: number, first: boolean, html: string) => (
    <div
      data-line={lineNo - (outputStarts.get(index) ?? 1)}
      className="flex cursor-text items-start gap-2 border-l-[length:var(--diff-border-size)] border-danger bg-danger-5 px-2 transition-colors hover:bg-danger-10"
      title="Unresolved conflict — click to edit the result, or pick lines above"
      onMouseDown={(e) => {
        e.preventDefault();
        startEdit(index, lineFromEvent(e));
      }}
    >
      <LineNo n={lineNo} />
      <span className="w-3.5 shrink-0" />
      <CodeText html={html} className="italic opacity-60" epoch={colorEpoch} />
      {first && (
        <span className="shrink-0 select-none whitespace-nowrap pl-3 text-[10px] font-medium leading-5 text-danger-80">
          Conflict {conflictIndices.indexOf(index) + 1} · unresolved
        </span>
      )}
    </div>
  );

  /**
   * The order the sides were taken, as VS Code's result lens writes it: "main + feature".
   * Empty until something is picked, so callers only render it on a resolved block.
   */
  const pickOrder = (index: number): string => {
    const block = blocks?.[index];
    if (!block || block.kind !== 'conflict') return '';
    const sides: Side[] = [];
    for (const p of picks.get(index) ?? []) if (!sides.includes(p.side)) sides.push(p.side);
    return sides.map((s) => sideLabel(block, s, headBranch)).join(' + ');
  };

  /** Result rows belonging to the conflict the sides pane is sitting on. */
  const activeOutputRow = (row: OutputRow) =>
    'block' in row && conflictIndices[activeConflict] === row.block;

  const renderOutputRow = (row: OutputRow, at: number) => {
    const inComment = outputComments[at] ?? false;
    const html =
      'text' in row
        ? highlightedLineHtml({
            text: row.text,
            language: outputLanguages?.[at] ?? outputLanguage,
            side: 'new',
            inComment,
            useWordDiff: false,
            runs: rustOutLines?.[at] ? runsFor(rustOutLines[at].key) : undefined,
          })
        : '';
    switch (row.kind) {
      case 'text':
        return (
          <div className="flex items-start px-2">
            <LineNo n={row.lineNo} />
            <span className="w-4 shrink-0" />
            <CodeText html={html} className="opacity-soft" epoch={colorEpoch} />
          </div>
        );
      case 'editor':
        return renderBlockEditor(row.block);
      case 'unresolved':
        return renderUnresolvedLine(row.block, row.lineNo, row.first, html);
      case 'deleted':
        return renderDeletedRow(row.block, row.side);
      case 'edited':
        return (
          <div
            data-line={row.lineNo - (outputStarts.get(row.block) ?? 1)}
            className="group relative flex cursor-text items-start gap-2 bg-accent-5 px-2 transition-shadow hover:ring-1 hover:ring-inset hover:ring-focus-soft"
            onMouseDown={(e) => {
              e.preventDefault();
              startEdit(row.block, lineFromEvent(e));
            }}
          >
            <LineNo n={row.lineNo} />
            <span className="flex w-4 shrink-0 items-center justify-center leading-5">
              <Pencil className="size-3 text-primary" />
            </span>
            <CodeText html={html} epoch={colorEpoch} />
            {row.first && renderRevertAction(row.block)}
          </div>
        );
      case 'pick':
        return (
          <div
            data-line={row.lineNo - (outputStarts.get(row.block) ?? 1)}
            className={cn(
              'flex cursor-text items-start gap-2 px-2 transition-shadow hover:ring-1 hover:ring-inset hover:ring-focus-soft',
              row.side === 'current' ? lineBg('deletion') : lineBg('addition'),
            )}
            onMouseDown={(e) => {
              e.preventDefault();
              startEdit(row.block, lineFromEvent(e));
            }}
          >
            <LineNo n={row.lineNo} />
            <span className="flex w-4 shrink-0 justify-center pt-1.5">
              <span
                className={cn(
                  'h-2.5 w-0.5 rounded-pill',
                  row.side === 'current' ? 'bg-diff-del-ink' : 'bg-diff-add-ink',
                )}
              />
            </span>
            <CodeText html={html} epoch={colorEpoch} />
            {row.first && (
              <span className="shrink-0 select-none whitespace-nowrap pl-3 text-[10px] font-medium leading-5 text-faint">
                Conflict {conflictIndices.indexOf(row.block) + 1} · {pickOrder(row.block)}
              </span>
            )}
          </div>
        );
    }
  };

  const renderLineControl = (index: number, side: Side, li: number) => {
    const picked = isPicked(index, side, li);
    return (
      <button
        type="button"
        className={cn(
          'mt-1 flex size-4 shrink-0 items-center justify-center rounded-shape-sm transition-opacity focus-visible:bg-accent-20 focus-visible:outline-none focus-visible:ring-0',
          picked
            ? side === 'current'
              ? 'text-info'
              : 'text-success'
            : 'text-muted opacity-0 hover:bg-surface-raised group-hover/line:opacity-100 focus-visible:opacity-100',
        )}
        aria-label={`Take line ${li + 1} from ${side}`}
        onClick={(e) => {
          e.stopPropagation();
          void toggleLine(index, side, li);
        }}
      >
        {picked ? <Check className="size-3" /> : <Plus className="size-3" />}
      </button>
    );
  };

  /** Take (or drop) the whole of one side. Shows its keycap on the active conflict. */
  const renderUseSide = (index: number, side: Side, active: boolean) => {
    const name = side === 'current' ? 'Current' : 'Incoming';
    const full = sideFullyPicked(index, side) && !blockEdits.has(index);
    const partial = !full && sidePartlyPicked(index, side);
    const blue = side === 'current';
    return (
      <button
        type="button"
        aria-pressed={full}
        aria-label={`${full ? 'Remove' : 'Accept'} ${name} for this conflict`}
        className={cn(
          'flex shrink-0 items-center gap-1 whitespace-nowrap rounded-shape-sm border px-1.5 text-[10px] font-medium leading-4 transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
          full
            ? blue
              ? 'border-info bg-info-20 text-info'
              : 'border-success bg-success-20 text-success'
            : partial
              ? blue
                ? 'border-info-60 text-info'
                : 'border-success-60 text-success'
              : blue
                ? 'border-border-subtle text-muted hover:border-info-60 hover:text-info'
                : 'border-border-subtle text-muted hover:border-success-60 hover:text-success',
        )}
        onClick={() => void toggleBlockSide(index, side)}
      >
        {full ? 'Remove' : 'Accept'} {name}
        {active && (
          <Kbd className="h-3.5 min-w-3.5 rounded-[3px] px-1 text-[9px]">{blue ? '←' : '→'}</Kbd>
        )}
      </button>
    );
  };

  /** Paint one conflict line: syntax highlight, plus a word diff against its counterpart. */
  const conflictLineHtml = (
    block: ConflictBlock,
    index: number,
    side: Side,
    row: ConflictPaneRow,
  ) => {
    const start = paneModel.lineStart.get(index);
    const base = (side === 'current' ? (start?.a ?? 1) : (start?.b ?? 1)) - 1;
    const li = (side === 'current' ? row.a : row.b) as number;
    const inComment = (side === 'current' ? sideComments.a : sideComments.b)[base + li] ?? false;
    const text = (side === 'current' ? block.current : block.incoming)[li];
    const sideLines = side === 'current' ? rustALines : rustBLines;
    const runs = sideLines?.[base + li] ? runsFor(sideLines[base + li].key) : undefined;
    const other =
      side === 'current'
        ? row.b === null
          ? null
          : block.incoming[row.b]
        : row.a === null
          ? null
          : block.current[row.a];
    return highlightedLineHtml({
      text,
      other,
      language:
        (side === 'current' ? sideLanguages.a : sideLanguages.b)?.[base + li] ??
        (side === 'current' ? language : incomingLanguage),
      side: side === 'current' ? 'old' : 'new',
      inComment,
      useWordDiff: useWord && row.a !== null && row.b !== null,
      runs,
    });
  };

  const renderSideLine = (
    block: ConflictBlock,
    index: number,
    side: Side,
    row: ConflictPaneRow,
  ) => {
    const lines = side === 'current' ? block.current : block.incoming;
    const li = side === 'current' ? row.a : row.b;
    const paneCls =
      side === 'current'
        ? 'border-l-[length:var(--diff-border-size)] border-r border-border-subtle border-l-diff-del-ink'
        : 'border-l-[length:var(--diff-border-size)] border-l-diff-add-ink';
    const start = paneModel.lineStart.get(index);
    const first = start ? (side === 'current' ? start.a : start.b) : null;
    if (lines.length === 0) {
      return (
        <div className={cn('min-w-0', paneCls)}>
          {row.first && (
            <label className="flex cursor-pointer items-center gap-2 px-3 py-1">
              <Checkbox
                checked={isPicked(index, side, EMPTY_SIDE)}
                onCheckedChange={() => void toggleLine(index, side, EMPTY_SIDE)}
                aria-label={`Take empty ${side} side (deletes this section)`}
              />
              <span className="font-mono text-xs italic leading-5 text-faint">
                (no lines — deletes this section)
              </span>
            </label>
          )}
        </div>
      );
    }
    if (li === null) return <div className={cn('min-w-0 bg-diff-blank diff-empty', paneCls)} />;
    return (
      <div className={cn('min-w-0', paneCls)}>
        <div
          role="button"
          tabIndex={-1}
          className={cn(
            'group/line flex cursor-pointer items-start gap-2 px-3 py-0.5 transition-colors',
            isPicked(index, side, li)
              ? lineBg(side === 'current' ? 'deletion' : 'addition')
              : 'hover:bg-surface-raised',
          )}
          onClick={() => void toggleLine(index, side, li)}
        >
          {renderLineControl(index, side, li)}
          <LineNo n={first === null ? null : first + li} />
          <CodeText html={conflictLineHtml(block, index, side, row)} epoch={colorEpoch} />
        </div>
      </div>
    );
  };

  const renderTextPair = (block: number, li: number, text: string) => {
    const aNo = (paneModel.lineStart.get(block)?.a ?? 1) + li;
    const bNo = (paneModel.lineStart.get(block)?.b ?? 1) + li;
    // Context is identical on both sides, so only the comment state can differ.
    const aHtml = highlightedLineHtml({
      text,
      language: sideLanguages.a?.[aNo - 1] ?? language,
      side: 'old',
      inComment: sideComments.a[aNo - 1] ?? false,
      useWordDiff: false,
      runs: rustALines?.[aNo - 1] ? runsFor(rustALines[aNo - 1].key) : undefined,
    });
    const bHtml = highlightedLineHtml({
      text,
      language: sideLanguages.b?.[bNo - 1] ?? incomingLanguage,
      side: 'new',
      inComment: sideComments.b[bNo - 1] ?? false,
      useWordDiff: false,
      runs: rustBLines?.[bNo - 1] ? runsFor(rustBLines[bNo - 1].key) : undefined,
    });
    return (
      <div className="grid grid-cols-2">
        <div className="flex min-w-0 items-start gap-2 border-r border-border-subtle px-3">
          <span className="mt-1 w-4 shrink-0" />
          <LineNo n={aNo} />
          <CodeText html={aHtml} className="opacity-70" epoch={colorEpoch} />
        </div>
        <div className="flex min-w-0 items-start gap-2 px-3">
          <span className="mt-1 w-4 shrink-0" />
          <LineNo n={bNo} />
          <CodeText html={bHtml} className="opacity-70" epoch={colorEpoch} />
        </div>
      </div>
    );
  };

  const renderPaneRow = (row: PaneRow) => {
    if (!blocks) return null;
    const block = blocks[row.block];
    if (row.kind === 'text') return renderTextPair(row.block, row.li, row.text);
    if (block.kind !== 'conflict') return renderTextPair(row.block, 0, '');
    const active = conflictIndices[activeConflict] === row.block;
    if (row.kind === 'header') {
      const state = blockState(row.block);
      return (
        // The gap above lifts the block off the flat context around it; the tint and the
        // rule colour are what say "you are here" while scrolling.
        <div className="pt-3">
          <div
            className={cn(
              'relative border-t',
              active ? 'border-t-primary bg-list-selected' : 'border-t-border bg-surface-raised',
            )}
          >
            <div className="flex items-center gap-2 px-3 py-1.5 pr-8">
              <span
                className={cn(
                  'text-[10px] font-semibold uppercase tracking-wide',
                  active ? 'text-primary' : 'text-muted',
                )}
              >
                Conflict {conflictIndices.indexOf(row.block) + 1}
              </span>
              {renderUseSide(row.block, 'current', active)}
              {renderUseSide(row.block, 'incoming', active)}
              {state !== 'unresolved' && (
                <span
                  className={cn(
                    'flex items-center gap-1 text-[10px] font-medium',
                    state === 'edited' ? 'text-primary' : 'text-success',
                  )}
                >
                  {state === 'edited' ? (
                    <Pencil className="size-2.5" />
                  ) : (
                    <Check className="size-3" />
                  )}
                  {state === 'edited' ? 'Manual Resolution' : 'resolved'}
                </span>
              )}
            </div>
            {block.base && block.base.length > 0 && (
              <div className="border-t border-border-subtle px-3 py-1">
                <div className="text-[10px] font-semibold uppercase text-muted">Base</div>
                {block.base.map((text, i) => (
                  <div key={i} className="flex min-w-0 items-start gap-2">
                    <span className="mt-1 w-4 shrink-0" />
                    <LineNo n={i + 1} />
                    <CodeText
                      html={highlightedLineHtml({
                        text,
                        language,
                        side: 'old',
                        inComment: false,
                        useWordDiff: false,
                      })}
                      epoch={colorEpoch}
                    />
                  </div>
                ))}
              </div>
            )}
            {(aiReady || aiBusy) && (
              <Hint label="Explain this conflict with AI">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="absolute right-1 top-1 z-10 h-6 w-6"
                  disabled={aiBusy}
                  aria-label="Explain this conflict with AI"
                  onClick={() => void explain(block.current.join('\n'), block.incoming.join('\n'))}
                >
                  {aiBusy ? (
                    <Logo size={14} animated="loop" className="logo-draw-loop" />
                  ) : (
                    <Sparkles className="size-3 text-primary" />
                  )}
                </Button>
              </Hint>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className={cn(row.last && 'pb-3')}>
        <div
          className={cn(
            'relative',
            active ? 'bg-accent-4' : 'bg-surface',
            row.last && cn('border-b', active ? 'border-b-primary' : 'border-b-border'),
          )}
        >
          <div className="grid grid-cols-2">
            {renderSideLine(block, row.block, 'current', row)}
            {renderSideLine(block, row.block, 'incoming', row)}
          </div>
        </div>
      </div>
    );
  };

  /**
   * Ticks down the right edge of the sides pane: where each conflict sits in the file,
   * what state it is in, and a click to jump there. Scrolling a long file otherwise gives
   * no clue how many are left or how far away they are.
   */
  const renderConflictRail = () => {
    if (total < 2) return null;
    const rowCount = Math.max(1, paneModel.rows.length);
    return (
      <div
        role="group"
        aria-label="Conflict map"
        className="absolute bottom-2 right-2.5 top-10 z-20 w-2"
      >
        {conflictIndices.map((blockIndex, i) => {
          const state = blockState(blockIndex);
          return (
            <button
              key={blockIndex}
              type="button"
              aria-label={`Go to conflict ${i + 1}, ${state}`}
              aria-current={i === activeConflict ? 'true' : undefined}
              style={{ top: `${((paneModel.blockStart.get(blockIndex) ?? 0) / rowCount) * 100}%` }}
              className={cn(
                'absolute left-0 w-2 rounded-shape-sm transition-all',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                state === 'unresolved'
                  ? 'bg-danger'
                  : state === 'edited'
                    ? 'bg-primary'
                    : 'bg-success',
                // The one you are on grows into a bar; the rest stay quiet ticks. Height
                // carries the state so the tick colour never has to fight a ring colour.
                i === activeConflict ? 'h-4' : 'h-1.5 opacity-dim hover:opacity-100',
              )}
              onClick={() => {
                setActiveConflict(i);
                scrollTopToBlock(blockIndex);
                scrollOutputToBlock(blockIndex);
              }}
            />
          );
        })}
      </div>
    );
  };

  const paneRowKey = (row: PaneRow) =>
    row.kind === 'header'
      ? `h${row.block}`
      : row.kind === 'text'
        ? `t${row.block}:${row.li}`
        : `c${row.block}:${row.a}:${row.b}`;

  const resultStatus =
    total === 0
      ? 'No conflict markers in this file. Mark it resolved to keep it as it is.'
      : resolvedCount === total
        ? 'Ready to mark resolved. Click any result line to edit it by hand.'
        : 'Pick lines from Current and Incoming above. Click any result line to edit it by hand.';

  return (
    // Radix Content traps Tab and restores focus on close. No scrim and no
    // scale animation: the overlay remounts on every file switch.
    <Dialog open>
      <DialogSurface
        ref={overlayRef}
        tabIndex={-1}
        className="fixed inset-0 z-50 flex flex-col bg-background outline-none"
        style={{ ['--gutter' as string]: `${gutterWidth(paneModel.lastLine)}px` }}
        aria-label={`Resolve conflicts in ${file}`}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          overlayRef.current?.focus({ preventScroll: true });
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (aiText !== null || aiBusy) {
            if (aiBusy) stopExplain();
            setAiText(null);
            return;
          }
          void requestClose();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        <header
          className={cn(
            'flex h-14 shrink-0 items-center gap-4 border-b border-border-subtle bg-surface px-4',
            isMac && 'pl-titlebar-controls',
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-shape bg-danger-wash text-danger">
            <GitMerge className="size-4" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-faint">
              Resolve conflicts
            </p>
            <p className="flex min-w-0 items-center gap-1.5 text-sm">
              <PathTip path={file} side="left" triggerClassName="min-w-0 flex-1">
                <FileLabel path={file} />
              </PathTip>
            </p>
          </div>
          {total > 0 && (
            <div
              className="flex shrink-0 items-center gap-2"
              aria-label={`${resolvedCount} of ${total} conflicts resolved`}
            >
              <span className="h-1.5 w-28 overflow-hidden rounded-pill bg-surface-raised">
                <span
                  className={cn(
                    'block h-full rounded-pill transition-[width] duration-300',
                    resolvedCount === total ? 'bg-success' : 'bg-primary',
                  )}
                  style={{ width: `${Math.round((resolvedCount / total) * 100)}%` }}
                />
              </span>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  resolvedCount === total ? 'text-success' : 'text-muted',
                )}
              >
                {resolvedCount} of {total} resolved
              </span>
            </div>
          )}
          {/* File stepper pins to the right, next to Mark resolved — a fixed edge, so the
            file-name length in the title never shifts the steps under a repeat click. */}
          <div className="ml-auto flex items-center gap-2">
            {conflicts.length > 1 && fileIndex >= 0 && (
              <>
                <Stepper
                  noun="File"
                  index={fileIndex}
                  count={conflicts.length}
                  wrap
                  prevHint="Previous conflicted file"
                  nextHint="Next conflicted file"
                  onStep={(delta: 1 | -1) => void switchFile(delta)}
                />
                <Separator orientation="vertical" className="mx-1 h-4" />
              </>
            )}
            <Hint
              label={
                externalState !== null ? (
                  'The file changed outside Bayon. Review the external update before saving.'
                ) : manualHasMarkers || (manualText === null && blockEditsHaveMarkers) ? (
                  'Remove the remaining <<<<<<< markers from the result first'
                ) : !canSave ? (
                  'Pick lines for every conflict (or edit the result by hand) first'
                ) : saving ? (
                  'Saving…'
                ) : (
                  <span className="flex items-center gap-1.5">
                    Write the result and mark the file resolved <Kbd>{modKey()}⏎</Kbd>
                  </span>
                )
              }
            >
              <Button size="sm" disabled={!canSave || saving} onClick={() => void save()}>
                {saving ? <Spinner className="text-primary-foreground" /> : <Check />}
                Mark resolved
              </Button>
            </Hint>
            <PaneCloseButton onClose={() => void requestClose()} />
          </div>
        </header>

        {externalState !== null && (
          <div className="flex shrink-0 items-center gap-3 border-b border-border-subtle bg-surface-raised px-4 py-2">
            <p role="status" className="min-w-0 flex-1 text-sm text-muted">
              {readError ??
                (externalState === 'resolved'
                  ? 'This file was resolved outside Bayon. Your draft has been kept; saving is disabled.'
                  : 'This file changed outside Bayon. Your draft has been kept. Reload to use the external changes.')}
            </p>
            {externalState === 'changed' ? (
              <Button size="sm" variant="secondary" onClick={() => void reloadExternal()}>
                Reload file
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  if (await confirmLeave()) openConflict(conflicts[0] ?? null);
                }}
              >
                {conflicts.length > 0 ? 'Next conflicted file' : 'Close conflict view'}
              </Button>
            )}
          </div>
        )}
        {!isDesktop() && (
          <details className="shrink-0 border-b border-border-subtle bg-surface px-4 py-1.5 text-xs text-muted">
            <summary className="cursor-pointer">Demo: external conflict changes</summary>
            <div className="flex gap-2 py-2">
              <Button size="sm" variant="ghost" onClick={() => void simulateExternal('edit')}>
                Edit externally
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void simulateExternal('clear')}>
                Clear markers externally
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void simulateExternal('resolve')}>
                Resolve and stage externally
              </Button>
            </div>
          </details>
        )}
        {!blocks ? (
          <div className="flex flex-1 items-center justify-center">
            {externalState === 'resolved' ? (
              <p className="text-sm text-muted">This file is no longer conflicted.</p>
            ) : (
              <Spinner className="size-5" />
            )}
          </div>
        ) : (
          <Group
            orientation="vertical"
            id="angkorgit-conflict-v2"
            className="min-h-0 flex-1"
            defaultLayout={splitLayout.defaultLayout}
            onLayoutChanged={splitLayout.onLayoutChanged}
          >
            <Panel id="sides" defaultSize="60%" minSize="25%" className="relative">
              <div ref={topScrollRef} className="relative h-full overflow-y-auto pb-6">
                <div className="sticky top-0 z-10 grid grid-cols-2 border-b border-border-subtle bg-surface">
                  <label className="flex cursor-pointer items-center gap-2 border-r border-t-[length:var(--diff-border-size)] border-border-subtle border-t-info-60 px-3 py-1.5">
                    <Hint label="Accept all current changes in this file">
                      <Checkbox
                        checked={allOfSidePicked('current')}
                        onCheckedChange={() => void togglePaneSide('current')}
                        aria-label="Accept All Current"
                      />
                    </Hint>
                    <Hint label={sideHint(repoState, 'current')}>
                      <Badge tone="info" className="shrink-0 cursor-help">
                        Current
                      </Badge>
                    </Hint>
                    <span className="min-w-0 flex-1 select-none truncate text-xs font-medium text-info">
                      {currentLabel}
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 border-t-[length:var(--diff-border-size)] border-t-success-60 px-3 py-1.5">
                    <Hint label="Accept all incoming changes in this file">
                      <Checkbox
                        checked={allOfSidePicked('incoming')}
                        onCheckedChange={() => void togglePaneSide('incoming')}
                        aria-label="Accept All Incoming"
                      />
                    </Hint>
                    <Hint label={sideHint(repoState, 'incoming')}>
                      <Badge tone="success" className="shrink-0 cursor-help">
                        Incoming
                      </Badge>
                    </Hint>
                    <span className="min-w-0 flex-1 select-none truncate text-xs font-medium text-success">
                      {incomingLabel}
                    </span>
                  </label>
                </div>
                {virtualized ? (
                  <div
                    ref={topListRef}
                    className="relative"
                    style={{ height: topVirtualizer.getTotalSize() }}
                  >
                    {topVirtualizer.getVirtualItems().map((item) => (
                      <div
                        key={item.key}
                        ref={topVirtualizer.measureElement}
                        data-index={item.index}
                        className="absolute left-0 w-full"
                        style={{ transform: `translateY(${item.start - topMargin}px)` }}
                      >
                        {renderPaneRow(paneModel.rows[item.index])}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div ref={topListRef}>
                    {paneModel.rows.map((row) => (
                      <div
                        key={paneRowKey(row)}
                        ref={row.kind === 'header' ? registerBlock(row.block) : undefined}
                      >
                        {renderPaneRow(row)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {renderConflictRail()}
              {(aiBusy || aiText) && (
                <div className="absolute bottom-3 right-3 z-20 flex max-h-[60%] w-[min(480px,90%)] flex-col overflow-hidden rounded-shape border border-accent-30 bg-surface-overlay shadow-soft">
                  <div className="flex shrink-0 items-center gap-2 border-b border-border-subtle px-3 py-1.5">
                    <Sparkles className="size-3.5 text-primary" />
                    <span className="text-xs font-semibold">
                      {aiBusy ? 'Explaining conflict…' : 'AI explanation'}
                    </span>
                    <Hint label={aiBusy ? 'Stop explaining' : 'Dismiss'}>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="ml-auto h-5 w-5"
                        aria-label={aiBusy ? 'Stop the AI explanation' : 'Dismiss AI explanation'}
                        onClick={() => (aiBusy ? stopExplain() : setAiText(null))}
                      >
                        <X className="size-3" />
                      </Button>
                    </Hint>
                  </div>
                  {aiBusy ? (
                    <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted">
                      <Logo size={16} animated="loop" className="logo-draw-loop shrink-0" /> Reading
                      both sides of the conflict…
                    </div>
                  ) : (
                    <div className="overflow-y-auto px-3 py-2 text-xs leading-relaxed">
                      <AiText text={aiText ?? ''} />
                    </div>
                  )}
                </div>
              )}
            </Panel>
            <ResizeSeparator className="h-px" aria-label="Resize conflict panels" />
            <Panel id="result" defaultSize="40%" minSize="20%" className="relative flex flex-col">
              <div className="flex items-center gap-2 border-b border-border-subtle bg-surface px-3 py-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Result
                </span>
                {total > 0 && (
                  <Stepper
                    noun="Conflict"
                    axis="y"
                    index={activeConflict}
                    count={total}
                    wrap
                    prevHint="Previous conflict (↑)"
                    nextHint="Next conflict (↓)"
                    onStep={jump}
                  />
                )}
                {manualText !== null ? (
                  <>
                    <Badge tone="primary">
                      <Pencil className="size-2.5" /> Manual Resolution
                    </Badge>
                    {manualHasMarkers && <Badge tone="danger">markers remain</Badge>}
                  </>
                ) : (
                  <>
                    <span className="min-w-0 truncate text-[10px] text-faint">{resultStatus}</span>
                    {blockEdits.size > 0 && (
                      <Badge tone="primary" className="shrink-0">
                        <Pencil className="size-2.5" /> {blockEdits.size} Manual Resolution
                        {blockEdits.size === 1 ? '' : 's'}
                      </Badge>
                    )}
                  </>
                )}
                <span className="ml-auto flex shrink-0 items-center gap-1">
                  {manualText === null ? (
                    <Hint label="Edit the whole result by hand">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Edit output by hand"
                        onClick={() => {
                          setEditingBlock(null);
                          setManualText(buildResult());
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    </Hint>
                  ) : (
                    <Hint label="Discard the hand-written result and rebuild from the checkboxes">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Reset manual edits"
                        onClick={() => void discardManual()}
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                    </Hint>
                  )}
                  <Hint label="Clear every pick and start over">
                    <Button variant="ghost" size="sm" onClick={() => void reset()}>
                      Reset
                    </Button>
                  </Hint>
                </span>
              </div>
              {manualText !== null ? (
                <textarea
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  spellCheck={false}
                  aria-label="Resolved file content (editable)"
                  className={cn(
                    'min-h-0 flex-1 resize-none bg-transparent px-4 py-2 font-mono text-xs leading-5 text-foreground',
                    'focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus-soft',
                  )}
                />
              ) : (
                <div ref={outputScrollRef} className="relative min-h-0 flex-1 overflow-y-auto py-1">
                  {virtualized ? (
                    <div
                      ref={outputListRef}
                      className="relative"
                      style={{ height: outputVirtualizer.getTotalSize() }}
                    >
                      {outputVirtualizer.getVirtualItems().map((item) => (
                        <div
                          key={item.key}
                          ref={outputVirtualizer.measureElement}
                          data-index={item.index}
                          className={cn(
                            'absolute left-0 w-full',
                            activeOutputRow(outputModel.rows[item.index]) && 'bg-accent-4',
                          )}
                          style={{ transform: `translateY(${item.start - outputMargin}px)` }}
                        >
                          {renderOutputRow(outputModel.rows[item.index], item.index)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div ref={outputListRef}>
                      {outputModel.rows.map((row, i) => (
                        <div
                          key={row.key}
                          className={cn(activeOutputRow(row) && 'bg-accent-4')}
                          ref={
                            row.kind !== 'text' && outputModel.blockRow.get(row.block) === i
                              ? registerOutputBlock(row.block)
                              : undefined
                          }
                        >
                          {renderOutputRow(row, i)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Panel>
          </Group>
        )}
      </DialogSurface>
    </Dialog>
  );
}
