import { truncateFilename, truncateMiddle } from '@angkorgit/core';
import { cn } from '@angkorgit/design-system';
import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { basename, dirname } from '@/shared/utils';

type FilePathLabelProps = {
  path: string;
  /** When false, only the basename is shown (tree rows). */
  showDir?: boolean;
  className?: string;
};

/** Soft break after each `/` so Hint tips prefer directory boundaries. */
function softBreakDirs(dir: string): string {
  return dir.split('/').join('/\u200B');
}

/**
 * Full path for `Hint` labels. Soft-breaks after `/`; the basename never wraps.
 * Use instead of a raw path string — tip chrome uses `overflow-wrap:anywhere`,
 * which otherwise splits mid-filename (`CreatePrD` / `ialog.tsx`).
 */
export function PathTipLabel({ path }: { path: string }) {
  const dir = dirname(path);
  const name = basename(path);
  return (
    <>
      {dir ? `${softBreakDirs(dir)}/` : null}
      <span className="whitespace-nowrap">{name}</span>
    </>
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
      <span className="sr-only">{path}</span>
      <span
        ref={rootRef}
        aria-hidden
        className="flex min-w-0 w-full overflow-hidden font-mono whitespace-nowrap"
      >
        {showDir && dirText ? (
          <span className="min-w-0 overflow-hidden text-faint">{dirText}</span>
        ) : null}
        <span ref={nameRef} className="shrink-0 text-foreground">
          {nameText}
        </span>
      </span>
    </span>
  );
});
