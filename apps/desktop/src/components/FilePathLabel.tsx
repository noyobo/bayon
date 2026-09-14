import { truncateMiddle } from '@angkorgit/core';
import { cn } from '@angkorgit/design-system';
import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { basename, dirname } from '@/shared/utils';

type FilePathLabelProps = {
  path: string;
  /** When false, only the basename is shown (tree rows). */
  showDir?: boolean;
  className?: string;
};

/**
 * Repo-relative path: faint `{dirname}/` + bright `{basename}`.
 * When space is tight, middle-ellipsis the directory; basename stays intact.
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

  useLayoutEffect(() => {
    if (!showDir || !dir) {
      setDirText('');
      return;
    }

    const root = rootRef.current;
    const nameEl = nameRef.current;
    if (!root || !nameEl) return;

    const full = `${dir}/`;
    const probe = document.createElement('span');
    probe.style.cssText =
      'position:absolute;visibility:hidden;pointer-events:none;white-space:nowrap';
    root.appendChild(probe);

    const fit = () => {
      probe.style.font = getComputedStyle(root).font;
      const avail = root.clientWidth - nameEl.offsetWidth;
      if (avail <= 0) {
        setDirText('');
        return;
      }
      probe.textContent = full;
      if (probe.offsetWidth <= avail) {
        setDirText(full);
        return;
      }
      let lo = 0;
      let hi = full.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        probe.textContent = truncateMiddle(full, mid);
        if (probe.offsetWidth <= avail) lo = mid;
        else hi = mid - 1;
      }
      setDirText(truncateMiddle(full, lo));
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
    <span ref={ref} className={cn('min-w-0', className)}>
      <span className="sr-only">{path}</span>
      <span
        ref={rootRef}
        aria-hidden
        className="flex min-w-0 overflow-hidden font-mono whitespace-nowrap"
      >
        {showDir && dirText ? <span className="text-faint">{dirText}</span> : null}
        <span ref={nameRef} className="shrink-0 text-foreground">
          {name}
        </span>
      </span>
    </span>
  );
});
