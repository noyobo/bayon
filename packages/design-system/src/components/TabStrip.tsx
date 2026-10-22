import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useArrowFocusGroup } from '../lib/arrowGroup';
import { cn } from '../lib/cn';
import { computeUnpinnedWidth, TAB_SIZE } from '../lib/tabWidth';
import { TabShoulder } from './TabShoulder';
import { Hint } from './Tooltip';

export interface TabStripItem<T = string> {
  id: T;
  label: string;
  icon?: ReactNode;
  title?: string;
  description?: string;
  pinned?: boolean;
}

export interface TabStripProps<T = string> {
  items: TabStripItem<T>[];
  activeId: T | null;
  onSelect: (id: T) => void;
  onClose: (id: T) => void;
  showHints?: boolean;
  hintContent?: (index: number) => string;
  size?: 'sm' | 'md';
  variant?: 'plate' | 'connected';
  /** Connected strip starts at the island edge: the first tab has no outer shoulder. */
  flushStart?: boolean;
  className?: string;
  onWheel?: (e: React.WheelEvent<HTMLDivElement>) => void;
  renderExtraContent?: (item: TabStripItem<T>, index: number) => ReactNode;
  maxTabWidth?: string;
  /** Pixel budget for equal-width tabs. When omitted, the strip measures itself. */
  availableWidth?: number;
  draggable?: boolean;
  onDragStart?: (id: T, e: React.DragEvent) => void;
  onDragEnd?: () => void;
  onDragOver?: (id: T, e: React.DragEvent) => void;
  onDragLeave?: (id: T) => void;
  onDrop?: (targetId: T, e: React.DragEvent) => void;
  onAuxClick?: (id: T, e: React.MouseEvent) => void;
  onContextMenu?: (id: T, e: React.MouseEvent) => void;
  draggingId?: T | null;
  dropTargetId?: T | null;
}

export function TabStrip<T extends string>({
  items,
  activeId,
  onSelect,
  onClose,
  showHints = false,
  hintContent,
  size = 'md',
  variant = 'plate',
  flushStart = false,
  className,
  onWheel,
  renderExtraContent,
  availableWidth,
  draggable = false,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onAuxClick,
  onContextMenu,
  draggingId,
  dropTargetId,
}: TabStripProps<T>) {
  const focusGroup = useArrowFocusGroup({
    axis: 'horizontal',
    circular: true,
    memorizeCurrent: true,
  });
  const listRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  const [frozenWidth, setFrozenWidth] = useState<number | null>(null);
  const metrics = TAB_SIZE[size];
  const pinnedCount = items.reduce((count, item) => count + (item.pinned ? 1 : 0), 0);
  const unpinnedCount = items.length - pinnedCount;
  const available = availableWidth ?? measured;
  const liveWidth = computeUnpinnedWidth(
    available,
    unpinnedCount,
    pinnedCount,
    metrics.min,
    metrics.max,
    metrics.pinned,
  );
  const tabWidth = frozenWidth ?? liveWidth;
  const textSize = size === 'sm' ? 'text-[10px]' : 'text-xs';
  const hintSize = size === 'sm' ? 'text-[10px]' : 'text-[11px]';
  const iconSize = size === 'sm' ? 'size-2.5' : 'size-3';
  const padding = size === 'sm' ? 'px-2' : 'px-2.5';
  const hintOffset = size === 'sm' ? '-left-2' : '-left-2.5';
  const hintPadding = size === 'sm' ? 'pl-1.5 pr-6' : 'pl-2 pr-7';
  const defaultHintContent = (index: number) => `⌘ ${index + 1}`;

  useEffect(() => {
    if (availableWidth != null) return;
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMeasured(el.clientWidth));
    ro.observe(el);
    setMeasured(el.clientWidth);
    return () => ro.disconnect();
  }, [availableWidth]);

  useEffect(() => {
    if (frozenWidth == null) return;
    // Resize still recomputes; a close while the pointer is in the strip does not.
    setFrozenWidth(liveWidth);
    // ponytail: freeze the whole strip, not per-tab close physics. Upgrade: lock
    // each tab's box on pointerdown so a resize mid-click does not shift the ×.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- count must not unlock
  }, [available]);

  return (
    <div
      {...focusGroup}
      ref={listRef}
      role="tablist"
      className={cn(
        'scrollbar-none flex h-full min-w-0 items-stretch gap-0.5 overflow-x-auto',
        variant === 'connected' && '-mx-[var(--island-radius)] px-[var(--island-radius)]',
        className,
      )}
      data-tab-hints={showHints || undefined}
      onWheel={onWheel}
      onPointerEnter={() => setFrozenWidth((held) => held ?? liveWidth)}
      onPointerLeave={() => setFrozenWidth(null)}
    >
      {items.map((item, index) => {
        const active = item.id === activeId;
        const connected = active && variant === 'connected';
        const flushLeft = flushStart && index === 0;
        const pinned = Boolean(item.pinned);
        return (
          <div
            key={item.id}
            draggable={draggable}
            onDragStart={(e) => onDragStart?.(item.id, e)}
            onDragEnd={onDragEnd}
            onDragOver={(e) => onDragOver?.(item.id, e)}
            onDragLeave={() => onDragLeave?.(item.id)}
            onDrop={(e) => onDrop?.(item.id, e)}
            onContextMenu={
              onContextMenu
                ? (e) => {
                    e.preventDefault();
                    onContextMenu(item.id, e);
                  }
                : undefined
            }
            style={{ width: pinned ? metrics.pinned : tabWidth }}
            className={cn(
              'no-drag group relative flex h-full min-w-0 shrink-0 cursor-default items-center gap-1.5 overflow-hidden rounded-tab motion-safe:transition-[width] motion-safe:duration-150',
              textSize,
              !pinned && padding,
              pinned && 'justify-center px-1',
              active
                ? variant === 'connected'
                  ? cn(
                      'z-[1] overflow-visible rounded-t-island rounded-b-none bg-island text-foreground',
                      flushLeft && 'rounded-tl-none',
                    )
                  : 'bg-tab-active text-tab-active-fg'
                : 'text-muted hover:bg-tab-hover hover:text-foreground',
              active && 'font-semibold',
              draggingId === item.id && 'opacity-quiet',
              dropTargetId === item.id && 'ring-1 ring-inset ring-focus-ring',
            )}
          >
            {connected && !flushLeft && <TabShoulder side="left" />}
            <Hint label={item.title ?? item.label} triggerClassName="flex h-full min-w-0 flex-1">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={item.label}
                aria-description={item.description}
                tabIndex={active ? 0 : -1}
                data-tab-id={item.id}
                data-pinned={pinned || undefined}
                className="relative flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-shape px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                onClick={() => onSelect(item.id)}
                onFocus={() => onSelect(item.id)}
                onContextMenu={
                  onContextMenu
                    ? (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onContextMenu(item.id, e);
                      }
                    : undefined
                }
                onKeyDown={(e) => {
                  if (e.key === 'Delete') {
                    e.preventDefault();
                    onClose(item.id);
                  }
                }}
                onAuxClick={(e) => {
                  if (pinned) return;
                  onAuxClick?.(item.id, e);
                }}
              >
                {index < 9 && (
                  <span
                    aria-hidden
                    className={cn(
                      'pointer-events-none absolute inset-y-0 z-[1] flex items-center whitespace-nowrap rounded-shape bg-gradient-to-r from-surface from-[45%] to-transparent font-medium tabular-nums text-primary transition-opacity duration-150',
                      hintOffset,
                      showHints ? 'opacity-100' : 'opacity-0',
                      hintSize,
                      hintPadding,
                    )}
                  >
                    {hintContent ? hintContent(index) : defaultHintContent(index)}
                  </span>
                )}
                {item.icon && (
                  <div className={cn('shrink-0', active ? 'text-primary' : 'text-faint')}>
                    {item.icon}
                  </div>
                )}
                {!pinned && (
                  <span className="min-w-0 select-none truncate" aria-hidden>
                    {item.label}
                  </span>
                )}
                {!pinned && renderExtraContent?.(item, index)}
              </button>
            </Hint>
            {!pinned && (
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Close ${item.label}`}
                className={cn(
                  'relative z-[2] shrink-0 rounded-shape-sm p-0.5 hover:bg-surface-overlay hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus-ring',
                  active ? 'text-muted' : 'text-transparent group-hover:text-muted',
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(item.id);
                }}
              >
                <X className={iconSize} />
              </button>
            )}
            {connected && <TabShoulder side="right" />}
          </div>
        );
      })}
    </div>
  );
}
