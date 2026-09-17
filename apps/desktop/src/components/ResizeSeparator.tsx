import { cn } from '@angkorgit/design-system';
import { Separator, type SeparatorProps } from 'react-resizable-panels';

const TIP = 'Drag to resize · double-click to reset';

/** Invisible hit strip between islands; hover shows a short centered primary pill. */
export function ResizeSeparator({ className, title = TIP, ...props }: SeparatorProps) {
  return (
    <Separator
      title={title}
      className={cn('bg-transparent outline-none', className)}
      {...props}
    />
  );
}
