import type { DiffLine } from '@bayon/core';
import { cn, Hint } from '@bayon/design-system';
import { ChevronDown, ChevronsUpDown, ChevronUp } from 'lucide-react';
import {
  DEFAULT_EXPAND_STEP,
  type ExpandButton,
  type ExpansionKind,
  expandClickTarget,
  unmodifiedLabel,
} from '../model/textDiffExpansion';
import { DiffSelectionMark, hunkHeaderTextClass, placedRow } from './diffRow';

/** Chrome's legacy stage names describe commit choices, not writes to Git's index. */
export type HunkStage = {
  isStaged: (hunkIndex: number) => boolean;
  isPartial?: (hunkIndex: number) => boolean;
  isLineSelected?: (line: DiffLine) => boolean;
  onLineToggle?: (line: DiffLine) => void;
  onToggle: (hunkIndex: number) => void;
};

/** Mixed rows carry a side bit so Expand grows that side, not the combined index. */
export function bindExpand(
  onExpand: (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void,
  staged?: boolean,
): (hunkIndex: number, kind: ExpansionKind) => void {
  if (staged == null) return onExpand;
  return (hunkIndex, kind) => onExpand(hunkIndex, kind, staged);
}

export function ChangeBarHunkButton({
  staged,
  partial = false,
  hunkIndex,
  onToggle,
  onHoverHunk,
  showCheck = true,
  tabIndex,
  className,
  style,
}: {
  staged: boolean;
  partial?: boolean;
  hunkIndex: number;
  onToggle: (hunkIndex: number) => void;
  onHoverHunk?: (hunkIndex: number | null) => void;
  showCheck?: boolean;
  tabIndex?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      aria-label={staged ? 'Exclude hunk from commit' : 'Include hunk in commit'}
      aria-pressed={partial ? 'mixed' : staged}
      tabIndex={tabIndex}
      className={cn(
        'group flex cursor-pointer',
        staged
          ? 'bg-diff-change-bar-checked hover:bg-diff-change-bar-checked-hover focus-visible:bg-diff-change-bar-checked-hover'
          : partial
            ? 'bg-diff-change-bar-partial hover:bg-diff-change-bar-hover focus-visible:bg-diff-change-bar-hover'
            : 'bg-diff-change-bar hover:bg-diff-change-bar-hover focus-visible:bg-diff-change-bar-hover',
        className,
      )}
      style={style}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onToggle(hunkIndex);
      }}
      onMouseEnter={() => onHoverHunk?.(hunkIndex)}
      onMouseLeave={() => onHoverHunk?.(null)}
      onFocus={() => onHoverHunk?.(hunkIndex)}
      onBlur={() => onHoverHunk?.(null)}
    >
      {showCheck ? (
        <DiffSelectionMark
          checked={staged}
          partial={partial}
          className={
            staged || partial ? 'text-diff-change-bar-check-on' : 'text-diff-change-bar-check'
          }
        />
      ) : null}
    </button>
  );
}

export function ChangeBarBlocks({
  blocks,
  hunkStage,
  onHoverHunk,
}: {
  blocks: { start: number; end: number; hunkIndex: number }[];
  hunkStage?: HunkStage;
  onHoverHunk?: (hunkIndex: number | null) => void;
}) {
  return blocks.map((block) =>
    hunkStage ? (
      <ChangeBarHunkButton
        key={`${block.start}-${block.end}`}
        staged={hunkStage.isStaged(block.hunkIndex)}
        partial={hunkStage.isPartial?.(block.hunkIndex)}
        hunkIndex={block.hunkIndex}
        onToggle={hunkStage.onToggle}
        onHoverHunk={onHoverHunk}
        className="absolute left-0 z-10 w-full"
        style={placedRow(block.start, block.end - block.start)}
      />
    ) : (
      <div
        key={`${block.start}-${block.end}`}
        className="absolute left-0 w-full bg-diff-change-bar"
        style={placedRow(block.start, block.end - block.start)}
      />
    ),
  );
}

/** One change-bar cell. `overlay` fills a positioned w-5 parent (split wrap). */
export function ChangeBarCell({
  active,
  overlay = false,
  showCheck = true,
  hunkStage,
  hunkIndex,
  onHoverHunk,
  tabIndex,
}: {
  active: boolean;
  overlay?: boolean;
  showCheck?: boolean;
  hunkStage?: HunkStage;
  hunkIndex: number;
  onHoverHunk?: (hunkIndex: number | null) => void;
  tabIndex?: number;
}) {
  if (!active) {
    return overlay ? null : <div className="w-5 shrink-0" aria-hidden />;
  }
  if (!hunkStage) {
    return (
      <div
        className={cn(overlay ? 'absolute inset-0' : 'w-5 shrink-0', 'bg-diff-change-bar')}
        aria-hidden
      />
    );
  }
  return (
    <ChangeBarHunkButton
      staged={hunkStage.isStaged(hunkIndex)}
      partial={hunkStage.isPartial?.(hunkIndex)}
      hunkIndex={hunkIndex}
      onToggle={hunkStage.onToggle}
      onHoverHunk={onHoverHunk}
      showCheck={showCheck}
      tabIndex={tabIndex}
      className={overlay ? 'absolute inset-0 w-full' : 'relative w-5 shrink-0 self-stretch'}
    />
  );
}

/** GitHub Desktop layout: directional controls stack in the header gutter. */
export function ExpandBar({
  hunkIndex,
  buttons,
  hidden,
  onExpand,
}: {
  hunkIndex: number;
  buttons: ExpandButton[];
  hidden: number;
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void;
}) {
  const count = Math.min(hidden, DEFAULT_EXPAND_STEP);
  const ordered =
    buttons.includes('down') && buttons.includes('up') ? (['down', 'up'] as const) : buttons;
  return (
    <div className="flex h-full w-full flex-col select-none" data-diff-expand>
      {ordered.map((button) => {
        const label =
          button === 'up' ? 'Expand Up' : button === 'down' ? 'Expand Down' : 'Expand All';
        const hint =
          button === 'all'
            ? `Expand all ${hidden} unchanged ${hidden === 1 ? 'line' : 'lines'} in this gap`
            : `${label} · ${count} ${count === 1 ? 'line' : 'lines'}`;
        return (
          <Hint key={button} label={hint} side="bottom" triggerClassName="flex h-5 w-full shrink-0">
            <button
              type="button"
              aria-label={label}
              onClick={() => {
                const target = expandClickTarget(hunkIndex, button, buttons);
                onExpand(target.hunkIndex, target.kind);
              }}
              className="flex h-full w-full items-center justify-center text-muted hover:bg-surface-overlay hover:text-foreground focus-visible:outline focus-visible:outline-1 focus-visible:outline-accent"
            >
              {button === 'up' ? (
                <ChevronUp className="size-3" aria-hidden />
              ) : button === 'down' ? (
                <ChevronDown className="size-3" aria-hidden />
              ) : (
                <ChevronsUpDown className="size-3" aria-hidden />
              )}
            </button>
          </Hint>
        );
      })}
    </div>
  );
}

export function DiffSpanLabel({ children }: { children: string }) {
  return (
    <div className="flex h-full min-w-0 flex-1 items-center px-3 font-mono text-[10px] leading-5 text-diff-chrome-label">
      {children}
    </div>
  );
}

/** Inline EOF sits in the line-number plate, right-aligned like the numbers. */
export function EofGutterLabel() {
  return (
    <span className="flex h-full w-full items-center justify-end pr-1.5 font-mono text-[10px] leading-5 text-diff-chrome-label">
      EOF
    </span>
  );
}

export function DiffHunkHeaderText({ header }: { header: string }) {
  return (
    <div className="flex h-full min-w-0 flex-1 items-center gap-2 px-3">
      <span className={hunkHeaderTextClass}>{header}</span>
    </div>
  );
}

export function UnmodifiedCaption({ hidden }: { hidden: number }) {
  return <DiffSpanLabel>{unmodifiedLabel(hidden)}</DiffSpanLabel>;
}

/** Full-width chrome stays outside the horizontally panned code layer. */
export function DiffChromeBar({
  split,
  lead = false,
  buttons,
  hidden = 0,
  hunkIndex = 0,
  onExpand,
  className,
  style,
  children,
}: {
  split: boolean;
  lead?: boolean;
  buttons?: ExpandButton[];
  hidden?: number;
  hunkIndex?: number;
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0', className)} style={style}>
      <div className="shrink-0" style={{ width: (split ? 40 : 82) + (lead ? 20 : 0) }}>
        {buttons?.length && onExpand ? (
          <ExpandBar hunkIndex={hunkIndex} buttons={buttons} hidden={hidden} onExpand={onExpand} />
        ) : null}
      </div>
      {children}
    </div>
  );
}
