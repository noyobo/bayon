import { truncateFilename, truncateMiddle } from '@bayon/core';
import { cn, Hint } from '@bayon/design-system';
import { forwardRef, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { basename, dirname } from '@/shared/utils';
import { FileTypeIcon } from './FileTypeIcon';
import { StatusBadge } from './StatusBadge';

type FilePathLabelProps = {
  path: string;
  /** When false, only the basename is shown (tree rows). */
  showDir?: boolean;
  className?: string;
};

/** Soft break after each `/` when a directory alone exceeds the tip width. */
function softBreakDirs(dir: string): string {
  return dir.split('/').join('/\u200B');
}

/** Hint `className` for path tips — wide enough for one dir line + one name line. */
export const pathTipClassName =
  'font-mono max-w-[min(36rem,calc(100vw-16px))] [overflow-wrap:break-word]';

/**
 * Full path for `Hint` labels: faint directory on its own row; status (optional)
 * + type icon + basename on the row below (`whitespace-nowrap`). Prefer this
 * over a raw path string — tip chrome uses `overflow-wrap:anywhere`, which
 * otherwise splits mid-filename or sprays the path across many slash breaks.
 */
export function PathTipLabel({
  path,
  kind,
}: {
  path: string;
  /** Working Copy / commit file status (`modified`, `new`, …). */
  kind?: string | null;
}) {
  const dir = dirname(path);
  const name = basename(path);
  return (
    <span className="flex flex-col gap-0.5">
      {dir ? <span className="text-faint">{softBreakDirs(dir)}/</span> : null}
      <span className="flex items-center gap-1.5 whitespace-nowrap">
        <StatusBadge kind={kind} />
        <FileTypeIcon path={path} />
        {name}
      </span>
    </span>
  );
}

/**
 * Path hover tip — owns Hint + PathTipLabel + pathTipClassName.
 * List rows: default `side="right"` + `triggerClassName="min-w-0 w-full"`.
 * Pane headers (Diff/Blame): `side="left"` + `triggerClassName="min-w-0 flex-1"`.
 */
export function PathTip({
  path,
  kind,
  side = 'right',
  align = 'start',
  triggerClassName = 'min-w-0 w-full',
  children,
}: {
  path: string;
  kind?: string | null;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  triggerClassName?: string;
  children: ReactNode;
}) {
  return (
    <Hint
      label={<PathTipLabel path={path} kind={kind} />}
      side={side}
      align={align}
      className={pathTipClassName}
      triggerClassName={triggerClassName}
    >
      {children}
    </Hint>
  );
}

/**
 * Repo-relative path: faint `{dirname}/` + bright `{basename}`.
 * Tight width: middle-ellipsis the directory first. If the basename alone still
 * overflows, drop the directory and ellipsis the stem while keeping the
 * extension (`VeryLongName...tsx`).
 *
 * A11y: full `path` is always exposed via `sr-only`. The truncated visual is
 * `aria-hidden` so AT never hears `...`. Mouse tips stay on the caller (`Hint`);
 * do not put native `title` here — it doubles with Hint. Forwards ref so `Hint`
 * can wrap this node with `asChild`.
 */
export const FilePathLabel = forwardRef<HTMLSpanElement, FilePathLabelProps>(function FilePathLabel(
  { path, showDir = true, className },
  ref,
) {
  const dir = dirname(path);
  const name = basename(path);
  const rootRef = useRef<HTMLSpanElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const [dirText, setDirText] = useState(() => (showDir && dir ? `${dir}/` : ''));
  const [nameText, setNameText] = useState(name);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const nameEl = nameRef.current;
    if (!root || !nameEl) return;

    const probe = document.createElement('span');
    // Absolute so it never steals flex space while measuring.
    probe.style.cssText =
      'position:absolute;visibility:hidden;pointer-events:none;white-space:nowrap';
    root.appendChild(probe);

    const fitName = (budgetPx: number): string => {
      probe.textContent = name;
      if (probe.offsetWidth <= budgetPx) return name;
      let lo = 0;
      let hi = name.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        probe.textContent = truncateFilename(name, mid);
        if (probe.offsetWidth <= budgetPx) lo = mid;
        else hi = mid - 1;
      }
      return truncateFilename(name, lo);
    };

    const fitDir = (budgetPx: number): string => {
      if (!showDir || !dir || budgetPx <= 0) return '';
      const full = `${dir}/`;
      probe.textContent = full;
      if (probe.offsetWidth <= budgetPx) return full;
      let lo = 0;
      let hi = full.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        probe.textContent = truncateMiddle(full, mid);
        if (probe.offsetWidth <= budgetPx) lo = mid;
        else hi = mid - 1;
      }
      return truncateMiddle(full, lo);
    };

    const fit = () => {
      // `font` shorthand is often "" in WebKit; copy faces explicitly (#86).
      const cs = getComputedStyle(nameEl);
      probe.style.fontFamily = cs.fontFamily;
      probe.style.fontSize = cs.fontSize;
      probe.style.fontWeight = cs.fontWeight;
      probe.style.fontStyle = cs.fontStyle;
      probe.style.letterSpacing = cs.letterSpacing;

      const width = root.clientWidth;
      if (width <= 0) return;

      probe.textContent = name;
      if (probe.offsetWidth <= width) {
        // Full basename fits — give leftover to the directory (#80 / #86).
        setNameText(name);
        setDirText(fitDir(width - probe.offsetWidth));
        return;
      }

      // Basename alone overflows — drop the directory, keep the extension (#87).
      setDirText('');
      setNameText(fitName(width));
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    return () => {
      ro.disconnect();
      probe.remove();
    };
  }, [path, showDir, dir, name]);

  return (
    <span ref={ref} className={cn('block min-w-0 w-full', className)}>
      <span className="sr-only select-none">{path}</span>
      <span
        ref={rootRef}
        aria-hidden
        className="flex min-w-0 w-full select-text overflow-hidden font-mono whitespace-nowrap"
      >
        {showDir && dirText ? (
          <span className="min-w-0 overflow-hidden text-muted group-data-[selected-file-row]:text-foreground">
            {dirText}
          </span>
        ) : null}
        <span ref={nameRef} className="shrink-0 text-foreground">
          {nameText}
        </span>
      </span>
    </span>
  );
});
