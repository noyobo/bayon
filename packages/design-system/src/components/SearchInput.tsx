import { Search } from 'lucide-react';
import * as React from 'react';
import { cn } from '../lib/cn';
import { Input, InputClearButton } from './Input';

export type SearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  /** Esc with empty value (e.g. hide the filter bar). */
  onClose?: () => void;
  /** Bump to focus (Inspector file filter). */
  focusSeq?: number;
  clearLabel?: string;
  autoFocus?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  'aria-label'?: string;
};

let consumedFocusSeq = 0;

/**
 * Compact search/filter field: highlighted border + soft outer halo + round clear.
 * Use for file lists, welcome recents, dialogs — not cmdk/find bars.
 */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      placeholder = 'Search…',
      className,
      inputClassName,
      onClose,
      focusSeq = 0,
      clearLabel = 'Clear search',
      autoFocus,
      onKeyDown,
      'aria-label': ariaLabel,
    },
    ref,
  ) => {
    const localRef = React.useRef<HTMLInputElement>(null);
    const setRefs = (node: HTMLInputElement | null) => {
      localRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };

    React.useEffect(() => {
      if (focusSeq === 0 || focusSeq === consumedFocusSeq) return;
      consumedFocusSeq = focusSeq;
      localRef.current?.focus();
    }, [focusSeq]);

    const clear = () => {
      onChange('');
      localRef.current?.focus();
    };

    return (
      <div className={cn('relative min-w-0', className)}>
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
        <Input
          ref={setRefs}
          value={value}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={ariaLabel ?? placeholder.replace(/…$/, '')}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              // Window capture already cleared a non-empty field and marked the event.
              if (e.defaultPrevented) return;
              e.preventDefault();
              e.stopPropagation();
              if (value) onChange('');
              else onClose?.();
              return;
            }
            onKeyDown?.(e);
          }}
          className={cn(
            'h-7 border-field-border bg-field-bg pl-8 text-xs shadow-raised',
            value && 'pr-7',
            inputClassName,
          )}
        />
        {value ? (
          <InputClearButton
            aria-label={clearLabel}
            className="absolute right-1.5 top-1/2 -translate-y-1/2"
            onClick={clear}
          />
        ) : null}
      </div>
    );
  },
);
SearchInput.displayName = 'SearchInput';
