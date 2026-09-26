import { cn } from '@bayon/design-system';
import { Separator, type SeparatorProps } from 'react-resizable-panels';

const TIP = 'Drag to resize · double-click to reset';

/** Hit strip between panels. Rest color is --seam-color (transparent until a line chrome). */
export function ResizeSeparator({ className, title = TIP, ...props }: SeparatorProps) {
  return (
    <Separator
      title={title}
      className={cn(
        'bg-seam outline-none focus-visible:ring-2 focus-visible:ring-focus-ring',
        className,
      )}
      {...props}
    />
  );
}
