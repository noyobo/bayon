import type { SyntaxLanguage } from '@bayon/core/fileAssociations';
import { Button, cn, Input } from '@bayon/design-system';
import { Popover, PopoverContent, PopoverTrigger } from '@bayon/design-system/popover';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export function SyntaxPicker({
  value,
  languages,
  label,
  onChange,
}: {
  value: string;
  languages: readonly SyntaxLanguage[];
  label: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const selected = languages.find((language) => language.id === value);
  const options = languages
    .filter((language) =>
      [language.id, language.label, ...language.extensions]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) => Number(b.id === value) - Number(a.id === value) || a.label.localeCompare(b.label),
    );
  const index = Math.min(active, Math.max(0, options.length - 1));
  useEffect(() => {
    if (open) activeOption.current?.scrollIntoView({ block: 'nearest' });
  }, [open, index, query]);
  function choose(id: string) {
    onChange(id);
    setOpen(false);
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery('');
        setActive(0);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="secondary"
          className="w-full justify-between"
          aria-label={`${label}: ${selected?.label ?? value}`}
          aria-haspopup="listbox"
        >
          <span className="truncate">
            {selected?.label ?? (value ? `${value} (unavailable)` : 'Select syntax…')}
          </span>
          <ChevronDown className="size-4 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
      >
        <div className="p-2">
          <Input
            ref={input}
            role="combobox"
            aria-label={`Search syntax for ${label}`}
            aria-expanded={open}
            aria-autocomplete="list"
            aria-controls={listId}
            aria-activedescendant={options[index] ? `${listId}-${index}` : undefined}
            placeholder="Search languages or extensions…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setActive(
                  Math.max(
                    0,
                    Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                  ),
                );
              } else if (event.key === 'Enter' && options[index]) {
                event.preventDefault();
                choose(options[index].id);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setOpen(false);
              }
            }}
          />
        </div>
        <div
          id={listId}
          role="listbox"
          aria-label="Supported syntax languages"
          className="max-h-72 overflow-y-auto p-1"
        >
          {options.map((language, optionIndex) => (
            <button
              key={language.id}
              id={`${listId}-${optionIndex}`}
              type="button"
              role="option"
              aria-selected={language.id === value}
              tabIndex={-1}
              ref={optionIndex === index ? activeOption : undefined}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-menu-item px-2 py-1.5 text-left text-sm',
                optionIndex === index
                  ? 'bg-list-selected text-foreground'
                  : 'text-muted hover:bg-list-hover',
              )}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(optionIndex)}
              onClick={() => choose(language.id)}
            >
              <span>{language.label}</span>
              {language.id === value && <Check className="size-4 shrink-0" />}
            </button>
          ))}
          {options.length === 0 && (
            <p className="p-2 text-sm text-muted" role="status">
              No matching syntax.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
