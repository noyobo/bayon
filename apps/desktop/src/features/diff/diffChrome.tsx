import { cn, Hint } from '@bayon/design-system';
import { Check, ChevronDown, ChevronsUpDown, ChevronUp } from 'lucide-react';
import { Fragment } from 'react';
import { hunkHeaderTextClass, placedRow } from './diffRow';
import {
  type ExpandButton,
  type ExpansionKind,
  expandClickTarget,
  unmodifiedLabel,
} from './textDiffExpansion';

export type HunkStage = {
  isStaged: (hunkIndex: number) => boolean;
  onToggle: (hunkIndex: number) => void;
};

/** Inline Expand sits on the line-number columns. Split Expand sits on the left of the span. */
export function expandPlace(split: boolean): 'span' | 'gutter' {
  return split ? 'span' : 'gutter';
}

/** Mixed rows carry a side bit so Expand grows that side, not the combined index. */
export function bindExpand(
  onExpand: (hunkIndex: number, kind: ExpansionKind, staged?: boolean) => void,
  staged?: boolean,
): (hunkIndex: number, kind: ExpansionKind) => void {
  if (staged == null) return onExpand;
  return (hunkIndex, kind) => onExpand(hunkIndex, kind, staged);
}

export function gutterExpandButtons(
  split: boolean,
  row: { kind: string; buttons?: ExpandButton[] },
): ExpandButton[] | undefined {
  if (expandPlace(split) !== 'gutter') return undefined;
  if ((row.kind === 'header' || row.kind === 'expand') && row.buttons?.length) return row.buttons;
  return undefined;
}

export function ChangeBarHunkButton({
  staged,
  hunkIndex,
  onToggle,
  onHoverHunk,
  showCheck = true,
  tabIndex,
  className,
  style,
}: {
  staged: boolean;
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
      aria-label={staged ? 'Unstage hunk' : 'Stage hunk'}
      aria-pressed={staged}
      tabIndex={tabIndex}
      className={cn(
        'group flex cursor-pointer',
        staged ? 'bg-diff-change-bar-checked' : 'bg-diff-change-bar',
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
        <span className="pointer-events-none absolute left-0 top-0 flex size-5 items-center justify-center">
          <Check
            className={cn(
              'size-3',
              staged
                ? 'text-diff-change-bar-check-on'
                : 'text-diff-change-bar-check opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
            )}
            aria-hidden
          />
        </span>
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
      hunkIndex={hunkIndex}
      onToggle={hunkStage.onToggle}
      onHoverHunk={onHoverHunk}
      showCheck={showCheck}
      tabIndex={tabIndex}
      className={overlay ? 'absolute inset-0 w-full' : 'relative w-5 shrink-0 self-stretch'}
    />
  );
}

const EXPAND_LABEL: Record<ExpandButton, string> = {
  up: 'Expand Up',
  down: 'Expand Down',
  all: 'Expand All',
};

function ExpandIcon({ button }: { button: ExpandButton }) {
  if (button === 'down') return <ChevronDown className="size-3" />;
  if (button === 'up') return <ChevronUp className="size-3" />;
  return <ChevronsUpDown className="size-3" />;
}

const EXPAND_ORDER: Record<ExpandButton, number> = { up: 0, all: 1, down: 2 };

export function ExpandBar({
  hunkIndex,
  buttons,
  onExpand,
  labeled = true,
}: {
  hunkIndex: number;
  buttons: ExpandButton[];
  onExpand: (hunkIndex: number, kind: ExpansionKind) => void;
  labeled?: boolean;
}) {
  const ordered = [...buttons].sort((a, b) => EXPAND_ORDER[a] - EXPAND_ORDER[b]);
  return (
    <div className="flex h-full shrink-0 select-none">
      {ordered.map((button) => {
        const label = EXPAND_LABEL[button];
        const handle = () => {
          const target = expandClickTarget(hunkIndex, button, buttons);
          onExpand(target.hunkIndex, target.kind);
        };
        const control = (
          <button
            type="button"
            aria-label={labeled ? label : undefined}
            aria-hidden={labeled ? undefined : true}
            tabIndex={labeled ? undefined : -1}
            onClick={handle}
            className={cn(
              'relative flex h-full w-10 items-center justify-center text-faint hover:text-muted',
              "hover:before:pointer-events-none hover:before:absolute hover:before:inset-x-0 hover:before:top-px hover:before:bottom-px hover:before:bg-surface-overlay hover:before:content-['']",
            )}
          >
            <span className="relative z-[1]">
              <ExpandIcon button={button} />
            </span>
          </button>
        );
        return labeled ? (
          <Hint key={button} label={label} side="right" triggerClassName="flex h-full w-10">
            {control}
          </Hint>
        ) : (
          <Fragment key={button}>{control}</Fragment>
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

/**
 * One span bar. Split paints Expand on the bar. Inline paints Expand only when
 * `lead` reserves the change-bar column (wrap). Virtual inline leaves Expand to the gutter.
 */
export function DiffChromeBar({
  split,
  buttons,
  hunkIndex = 0,
  onExpand,
  labeled = true,
  lead = false,
  className,
  style,
  children,
}: {
  split: boolean;
  buttons?: ExpandButton[];
  hunkIndex?: number;
  onExpand?: (hunkIndex: number, kind: ExpansionKind) => void;
  labeled?: boolean;
  lead?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const expand =
    buttons?.length && onExpand ? (
      <ExpandBar hunkIndex={hunkIndex} buttons={buttons} onExpand={onExpand} labeled={labeled} />
    ) : null;
  const place = expandPlace(split);
  const showExpand = place === 'span' || (lead && place === 'gutter');
  return (
    <div className={cn('flex min-w-0', className)} style={style}>
      {lead ? <div className="w-5 shrink-0" aria-hidden /> : null}
      {showExpand ? expand : null}
      {children}
    </div>
  );
}
