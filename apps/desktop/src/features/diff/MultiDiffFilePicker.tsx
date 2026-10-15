import type { FileDiff } from '@bayon/core';
import { Button, cn, SearchInput } from '@bayon/design-system';
import { Popover, PopoverContent, PopoverTrigger } from '@bayon/design-system/popover';
import { useState } from 'react';
import { DiffStat } from '@/components/DiffStat';
import { FileLabel } from '@/components/FileMenuLabel';
import { useListFocus } from '@/shared/useListFocus';

export function MultiDiffFilePicker({
  files,
  index,
  onPick,
}: {
  files: FileDiff[];
  index: number;
  onPick: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) =>
      `${file.path} ${file.oldPath ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const choose = ({ index }: { index: number }) => {
    onPick(index);
    setOpen(false);
  };
  const focus = useListFocus({
    items: filtered,
    open,
    onSelect: choose,
    onClose: () => setOpen(false),
  });
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-auto px-1 text-[10px] tabular-nums"
          aria-label="Choose file"
        >
          File {index + 1} of {files.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Choose a changed file"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          focus.inputRef.current?.focus();
        }}
      >
        <SearchInput
          ref={focus.inputRef}
          value={query}
          onChange={setQuery}
          onKeyDown={focus.handleInputKeyDown}
          aria-label="Search changed files"
          placeholder="Search by path…"
        />
        <div ref={focus.listRef} className="mt-2 max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="p-3 text-sm text-faint">No matching files.</p>
          ) : (
            filtered.map((item, i) => (
              <button
                type="button"
                key={item.file.path}
                {...focus.getItemProps(i)}
                data-selected={focus.activeIndex === i}
                className={cn(
                  'menu-selection flex w-full items-center gap-2 rounded-shape px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-soft',
                  focus.activeIndex === i && 'bg-list-selected',
                )}
                onClick={() => choose(item)}
              >
                <FileLabel path={item.file.path} />
                <DiffStat
                  additions={item.file.additions}
                  deletions={item.file.deletions}
                  className="ml-auto shrink-0 text-xs"
                />
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
