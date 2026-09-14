import { cn } from '@angkorgit/design-system';
import { Separator, type SeparatorProps } from 'react-resizable-panels';

const TIP = 'Drag to resize · double-click to reset';

/** Thin seam for react-resizable-panels; hover shows a short centered primary pill (#84). */
export function ResizeSeparator({ className, title = TIP, ...props }: SeparatorProps) {
  return <Separator title={title} className={cn('bg-border-subtle', className)} {...props} />;
}
