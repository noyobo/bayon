import { cn } from '@angkorgit/design-system';
import { CircleSlash, Pencil } from 'lucide-react';
import { themeBase, useSettings } from '@/features/settings/store';
import { editorMark, markNeedsPlate, markPaths } from '@/shared/editorIcon';

export function EditorIcon({ id, className }: { id: string; className?: string }) {
  const theme = useSettings((s) => s.theme);
  const dark = themeBase(theme) === 'dark';
  const mark = editorMark(id);
  if (!mark) {
    const Fallback = id === 'none' ? CircleSlash : Pencil;
    return <Fallback className={cn('size-4 shrink-0', className)} aria-hidden />;
  }
  return (
    <span
      className={cn(
        'inline-flex size-4 shrink-0 items-center justify-center rounded-[3px]',
        dark && markNeedsPlate(mark.hex) && 'bg-foreground p-px',
        className,
      )}
      aria-hidden
    >
      <svg viewBox={mark.viewBox ?? '0 0 24 24'} className="size-full">
        {markPaths(mark).map((p) => (
          <path key={p.fill} d={p.d} fill={p.fill} />
        ))}
      </svg>
    </span>
  );
}
