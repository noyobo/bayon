import * as React from 'react';
import { cn } from '../lib/cn';

export const editableShellClass =
  'rounded-field border-field border-field-border bg-field-bg shadow-raised transition-colors focus-within:border-field-focus-border focus-within:ring-[length:var(--focus-ring-width)] focus-within:ring-field-focus';

export const EditableShell = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn(editableShellClass, className)} {...props} />
  ),
);
EditableShell.displayName = 'EditableShell';
