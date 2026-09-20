import type { LabelHTMLAttributes, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Label → control stack. Uses `--field-gap` (`gap-field`).
 * Settings highlight stays in SettingCard — pass already-highlighted `label`.
 */
export function FormField({
  label,
  hint,
  children,
  className,
  ...rest
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
} & Omit<LabelHTMLAttributes<HTMLLabelElement>, 'children'>) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-field', className)} {...rest}>
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
        <span>{label}</span>
        {hint ? <span className="font-normal text-faint">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}
