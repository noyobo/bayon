import { DropdownMenuLabel, DropdownMenuSeparator } from '@angkorgit/design-system';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { FileTypeIcon } from './FileTypeIcon';

export const fileMenuContentClass =
  '[&_[role=menuitem]]:py-1 [&_[role=menuitem]]:gap-1.5 [&_[role=menuitem]]:text-xs [&_[role=menuitem]>:first-child]:size-3.5 [&_[role=menuitem]_svg]:size-3.5 [&_[role=menuitem]_img]:size-3.5 [&_[role=separator]]:my-0.5';

/** File path header for context menus: type icon, filename in view, fade after the icon. */
export function FileMenuLabel({ path }: { path: string }) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const pinEnd = () => {
      const clip = el.scrollWidth > el.clientWidth + 1;
      setOverflows(clip);
      el.scrollLeft = clip ? el.scrollWidth : 0;
    };
    pinEnd();
    const ro = new ResizeObserver(pinEnd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [path]);

  return (
    <Fragment>
      <DropdownMenuLabel className="flex max-w-64 items-center gap-1.5 py-1 font-mono">
        <FileTypeIcon path={path} className="size-3.5" />
        <span className="relative min-w-0 flex-1">
          <span ref={textRef} className="block overflow-hidden whitespace-nowrap">
            {path}
          </span>
          {overflows && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-surface-overlay from-[45%] to-transparent"
            />
          )}
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
    </Fragment>
  );
}
