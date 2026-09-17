import * as React from 'react';
import { cn } from '../lib/cn';

export const editableShellClass =
  'rounded-md border border-border bg-surface shadow-sm transition-colors focus-within:border-primary/80 focus-within:ring-4 focus-within:ring-primary/15';

export const EditableShell = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    data-island-nav-item
    data-island-interactive
    data-island-editable-frame
    className={cn(editableShellClass, className)}
    {...props}
  />
));
EditableShell.displayName = 'EditableShell';
