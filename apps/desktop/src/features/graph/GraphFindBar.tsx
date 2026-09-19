import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EditableShell,
  Hint,
  Input,
  InputClearButton,
  Spinner,
} from '@angkorgit/design-system';
import { Check, ChevronDown, ChevronUp, Search, User } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { RelativeTime } from '@/components/RelativeTime';

export type GraphFindMode = 'search' | 'author';

export type GraphFindAuthor = {
  name: string;
  email: string;
  /** Unix seconds of this author's newest loaded commit. */
  lastCommitTime: number;
};

type FindNav = {
  text: string;
  author: string;
  matches: unknown[];
  truncated: boolean;
  active: number;
  loading: boolean;
} | null;

type Props = {
  find: FindNav;
  authors: readonly GraphFindAuthor[];
  inputRef: RefObject<HTMLInputElement | null>;
  onQueryChange: (query: { text: string; author: string }) => void;
  onStep: (delta: -1 | 1) => void;
};

function authorFromFind(
  authors: readonly GraphFindAuthor[],
  name: string | undefined,
): GraphFindAuthor | null {
  const needle = name?.trim();
  if (!needle) return null;
  return (
    authors.find((a) => a.name === needle) ?? {
      name: needle,
      email: '',
      lastCommitTime: 0,
    }
  );
}

export function GraphFindBar({ find, authors, inputRef, onQueryChange, onStep }: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [mode, setMode] = useState<GraphFindMode>(find?.author && !find.text ? 'author' : 'search');
  const [draft, setDraft] = useState(mode === 'author' ? (find?.author ?? '') : (find?.text ?? ''));
  const [selected, setSelected] = useState<GraphFindAuthor | null>(() =>
    authorFromFind(authors, find?.author),
  );
  const [authorOpen, setAuthorOpen] = useState(false);
  const [authorIndex, setAuthorIndex] = useState(0);
  const [listBox, setListBox] = useState<{ top: number; left: number; width: number } | null>(null);

  const filteredAuthors = (() => {
    const q = draft.trim().toLowerCase();
    if (!q || (selected && draft.trim() === selected.name)) return [...authors];
    return authors.filter(
      (a) => a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q),
    );
  })();

  const showSelectedChrome = mode === 'author' && selected !== null && !authorOpen;

  const syncListBox = () => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setListBox({ top: r.bottom + 4, left: r.left, width: r.width });
  };

  useLayoutEffect(() => {
    if (!authorOpen) {
      setListBox(null);
      return;
    }
    syncListBox();
    window.addEventListener('resize', syncListBox);
    window.addEventListener('scroll', syncListBox, true);
    return () => {
      window.removeEventListener('resize', syncListBox);
      window.removeEventListener('scroll', syncListBox, true);
    };
  }, [authorOpen]);

  useEffect(() => {
    if (mode !== 'search') return;
    const text = draft.trim();
    const timer = setTimeout(() => onQueryChange({ text, author: '' }), 300);
    return () => clearTimeout(timer);
  }, [draft, mode, onQueryChange]);

  useEffect(() => {
    if (!authorOpen) return;
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setAuthorOpen(false);
      setDraft(selected?.name ?? '');
    };
    window.addEventListener('pointerdown', onPointer);
    return () => window.removeEventListener('pointerdown', onPointer);
  }, [authorOpen, selected]);

  useEffect(() => {
    setAuthorIndex(0);
  }, [draft, mode]);

  useEffect(() => {
    if (!authorOpen) return;
    optionRefs.current[authorIndex]?.scrollIntoView({ block: 'nearest' });
  }, [authorIndex, authorOpen, filteredAuthors.length]);

  // Capture-phase so ↑/↓/Enter reach the list before Graph shortcuts.
  useEffect(() => {
    if (mode !== 'author' || !authorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        if (filteredAuthors.length === 0) return;
        setAuthorIndex((i) => Math.min(i + 1, filteredAuthors.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (filteredAuthors.length === 0) return;
        setAuthorIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter') {
        const pick = filteredAuthors[authorIndex];
        if (!pick) return;
        e.preventDefault();
        e.stopPropagation();
        pickAuthor(pick);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setAuthorOpen(false);
        setDraft(selected?.name ?? '');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mode, authorOpen, authorIndex, filteredAuthors, selected]);

  const switchMode = (next: GraphFindMode) => {
    if (next === mode) return;
    setMode(next);
    setDraft('');
    setSelected(null);
    setAuthorOpen(next === 'author');
    onQueryChange({ text: '', author: '' });
    if (next === 'author') queueMicrotask(() => inputRef.current?.focus());
  };

  const pickAuthor = (author: GraphFindAuthor) => {
    setDraft(author.name);
    setSelected(author);
    setAuthorOpen(false);
    onQueryChange({ text: '', author: author.name });
  };

  const clearAuthor = () => {
    setDraft('');
    setSelected(null);
    setAuthorOpen(true);
    onQueryChange({ text: '', author: '' });
    inputRef.current?.focus();
  };

  const openAuthorList = () => {
    setAuthorOpen(true);
    if (selected && draft.trim() === selected.name) setDraft('');
    inputRef.current?.focus();
  };

  const onSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (!draft) return;
      e.preventDefault();
      setDraft('');
      onQueryChange({ text: '', author: '' });
      return;
    }
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const backwards = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey);
    onStep(backwards ? -1 : 1);
  };

  const onAuthorFieldKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (authorOpen) {
        e.preventDefault();
        setAuthorOpen(false);
        setDraft(selected?.name ?? '');
        return;
      }
      if (!selected && !draft) return;
      e.preventDefault();
      clearAuthor();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!authorOpen) openAuthorList();
      // Movement handled by capture listener once open.
      return;
    }
    if (e.key === 'Enter' && !authorOpen && selected) {
      e.preventDefault();
      onStep(e.shiftKey ? -1 : 1);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <EditableShell
        ref={rootRef}
        className="relative flex h-7 min-w-0 w-72 max-w-full shrink items-stretch overflow-hidden"
      >
        <DropdownMenu>
          <Hint
            label={mode === 'search' ? 'Search commits' : 'Find author'}
            triggerClassName="flex h-full shrink-0"
          >
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Find mode"
                className="inline-flex h-full items-center gap-0.5 border-r border-border-subtle px-1.5 text-faint hover:bg-surface-raised hover:text-foreground focus-visible:bg-primary/15 focus-visible:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
              >
                {mode === 'search' ? (
                  <Search className="size-3.5" aria-hidden />
                ) : (
                  <User className="size-3.5" aria-hidden />
                )}
                <ChevronDown className="size-2.5 opacity-70" aria-hidden />
              </button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="start" compact>
            <DropdownMenuItem onSelect={() => switchMode('search')}>
              <Search />
              Search commits
              {mode === 'search' && <Check className="ml-auto" />}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => switchMode('author')}>
              <User />
              Find author
              {mode === 'author' && <Check className="ml-auto" />}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="relative min-w-0 flex-1">
          <Input
            ref={inputRef}
            value={draft}
            onChange={(e) => {
              const value = e.target.value;
              setDraft(value);
              if (mode === 'author') {
                if (selected && value.trim() !== selected.name) {
                  setSelected(null);
                  onQueryChange({ text: '', author: '' });
                }
                setAuthorOpen(true);
              }
            }}
            onFocus={() => {
              if (mode === 'author') setAuthorOpen(true);
            }}
            onKeyDown={mode === 'author' ? onAuthorFieldKeyDown : onSearchKeyDown}
            placeholder={mode === 'search' ? 'Search commits…' : 'Find author…'}
            role={mode === 'author' ? 'combobox' : undefined}
            aria-autocomplete={mode === 'author' ? 'list' : undefined}
            aria-expanded={mode === 'author' ? authorOpen : undefined}
            aria-controls={mode === 'author' && authorOpen ? listId : undefined}
            aria-activedescendant={
              mode === 'author' && authorOpen && filteredAuthors[authorIndex]
                ? `${listId}-opt-${authorIndex}`
                : undefined
            }
            className={cn(
              'h-full min-w-0 w-full rounded-none border-0 bg-transparent pl-2 text-xs shadow-none focus-visible:ring-0',
              draft || selected ? 'pr-7' : 'pr-2',
              showSelectedChrome && 'text-transparent caret-transparent',
            )}
          />
          {showSelectedChrome && selected && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 right-7 flex min-w-0 items-center gap-0.5 overflow-hidden px-2"
              aria-hidden
            >
              <span className="shrink-0 whitespace-nowrap text-xs text-foreground">
                {selected.name}
              </span>
              {selected.email ? (
                <span className="flex min-w-0 items-center text-[10px] leading-none text-faint">
                  <span className="shrink-0">(</span>
                  <span className="min-w-0 truncate">{selected.email}</span>
                  <span className="shrink-0">)</span>
                </span>
              ) : null}
            </div>
          )}
          {(draft || selected) && (
            <InputClearButton
              aria-label={mode === 'author' ? 'Clear author' : 'Clear search'}
              className="absolute right-1.5 top-1/2 -translate-y-1/2"
              onClick={() => {
                if (mode === 'author') clearAuthor();
                else {
                  setDraft('');
                  onQueryChange({ text: '', author: '' });
                  inputRef.current?.focus();
                }
              }}
            />
          )}
        </div>

        {mode === 'author' && (
          <button
            type="button"
            aria-label={authorOpen ? 'Close author list' : 'Open author list'}
            aria-expanded={authorOpen}
            aria-controls={listId}
            className="inline-flex h-full w-7 shrink-0 items-center justify-center border-l border-border-subtle text-faint hover:bg-surface-raised hover:text-foreground focus-visible:bg-primary/15 focus-visible:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
            onClick={() => {
              if (authorOpen) {
                setAuthorOpen(false);
                setDraft(selected?.name ?? '');
              } else {
                openAuthorList();
              }
            }}
          >
            <ChevronDown
              className={cn('size-3.5 transition-transform', authorOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
        )}

        {mode === 'author' &&
          authorOpen &&
          listBox &&
          createPortal(
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Authors"
              className="fixed z-[200] max-h-56 overflow-y-auto rounded-lg border border-border bg-surface-overlay p-1 shadow-soft"
              style={{ top: listBox.top, left: listBox.left, width: listBox.width }}
            >
              {filteredAuthors.length === 0 ? (
                <li className="px-2 py-1.5 text-xs text-faint">No authors</li>
              ) : (
                filteredAuthors.map((author, i) => (
                  <li key={`${author.email}\0${author.name}`} role="none">
                    <button
                      ref={(el) => {
                        optionRefs.current[i] = el;
                      }}
                      id={`${listId}-opt-${i}`}
                      type="button"
                      role="option"
                      aria-selected={i === authorIndex}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs outline-none',
                        i === authorIndex ? 'bg-primary/10' : 'hover:bg-surface-raised',
                      )}
                      onMouseEnter={() => setAuthorIndex(i)}
                      onClick={() => pickAuthor(author)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">
                          {author.name}
                        </span>
                        <span className="block truncate text-[10px] text-faint">
                          {author.email}
                        </span>
                      </span>
                      <RelativeTime
                        time={author.lastCommitTime}
                        side="left"
                        className="shrink-0 text-[10px] text-faint"
                      />
                      {selected?.name === author.name && selected.email === author.email ? (
                        <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
                      ) : null}
                    </button>
                  </li>
                ))
              )}
            </ul>,
            document.body,
          )}
      </EditableShell>

      {find &&
        (find.loading && find.matches.length === 0 ? (
          <Spinner className="size-3.5 text-faint" />
        ) : find.matches.length === 0 ? (
          <span className="text-xs text-danger">No matches</span>
        ) : (
          <span
            className="flex h-7 items-center gap-0.5 rounded-md border border-border-subtle bg-surface-raised px-1"
            aria-label={`Match ${find.active + 1} of ${find.matches.length}${find.truncated ? ' or more' : ''}`}
          >
            <Hint label="Previous match (Shift+Enter)">
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-5"
                aria-label="Previous match"
                onClick={() => onStep(-1)}
              >
                <ChevronUp className="size-3.5" />
              </Button>
            </Hint>
            <span className="whitespace-nowrap px-1 text-[10px] font-medium tabular-nums text-muted">
              {find.active + 1} of {find.matches.length}
              {find.truncated ? '+' : ''}
            </span>
            <Hint label="Next match (Enter)">
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-5"
                aria-label="Next match"
                onClick={() => onStep(1)}
              >
                <ChevronDown className="size-3.5" />
              </Button>
            </Hint>
          </span>
        ))}
    </div>
  );
}
