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
  options: readonly { value: T; label: string; icon: LucideIcon }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex shrink-0 items-center rounded-button bg-surface-raised"
    >
      {options.map(({ value: next, label: hint, icon: Icon }) => (
        <Hint key={next} label={hint}>
          <ToggleButton
            size="icon-sm"
            aria-label={hint}
            pressed={value === next}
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
