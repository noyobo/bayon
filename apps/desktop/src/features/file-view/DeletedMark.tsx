import { cn } from '@bayon/design-system';
import { FILE_STATUS_META } from '@/components/fileStatus';

/**
 * Top-left marker on a deleted document. Same letter, word, and color the file
 * lists use, so `D` cannot mean two things in one window.
 */
export function DeletedMark() {
  const meta = FILE_STATUS_META.deleted;
  return (
    <span className={cn('flex shrink-0 items-center gap-1 text-xs', meta.tone)}>
      <span className="font-mono" aria-hidden>
        {meta.mark}
      </span>
      {meta.label}
    </span>
  );
}
