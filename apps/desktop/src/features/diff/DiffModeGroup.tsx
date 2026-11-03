import { Hint, ToggleButton } from '@bayon/design-system';
import type { LucideIcon } from 'lucide-react';

export function DiffModeGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly {
    value: T;
    label: string;
    /** Longer mouse/AT tip. Falls back to `label`. */
    hint?: string;
    icon: LucideIcon;
    disabled?: boolean;
  }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 items-center rounded-button bg-surface-raised"
    >
      {options.map(({ value: next, label: name, hint, icon: Icon, disabled }) => (
        <Hint key={next} label={hint ?? name}>
          <ToggleButton
            size="icon-sm"
            aria-label={name}
            pressed={value === next}
            disabled={disabled}
            onClick={() => {
              if (value !== next) onChange(next);
            }}
          >
            <Icon className="size-3.5" />
          </ToggleButton>
        </Hint>
      ))}
    </div>
  );
}
