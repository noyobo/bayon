import {
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EditableShell,
  Hint,
  Input,
  InputClearButton,
  menuItemClass,
  Spinner,
  Stepper,
} from '@bayon/design-system';
import { Popover, PopoverAnchor, PopoverContent } from '@bayon/design-system/popover';
import { Command } from 'cmdk';
import { Check, ChevronDown, Search, User } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { RelativeTime } from '@/components/RelativeTime';
import { ScrollView } from '@/components/ScrollView';
import { useGraph } from './store';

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
  onQueryChange: (query: { text: string; author: string }, since?: number) => void;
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
  const fieldRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<GraphFindMode>(find?.author && !find.text ? 'author' : 'search');
  const [draft, setDraft] = useState(mode === 'author' ? (find?.author ?? '') : (find?.text ?? ''));
  const [selected, setSelected] = useState<GraphFindAuthor | null>(() =>
    authorFromFind(authors, find?.author),
  );
  const [authorOpen, setAuthorOpen] = useState(false);
  const draftSelection = useRef(useGraph.getState().selectionEpoch());
  const publishQuery = useEffectEvent((text: string, since: number) =>
    onQueryChange({ text, author: '' }, since),
  );

  const filteredAuthors = (() => {
    const q = draft.trim().toLowerCase();
    if (!q || (selected && draft.trim() === selected.name)) return [...authors];
    return authors.filter(
      (a) => a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q),
    );
  })();

  const showSelectedChrome = mode === 'author' && selected !== null && !authorOpen;

  useEffect(() => {
    if (mode !== 'search') return;
    const text = draft.trim();
    const since = draftSelection.current;
    const timer = setTimeout(() => publishQuery(text, since), 300);
    return () => clearTimeout(timer);
  }, [draft, mode]);

  const closeAuthorList = () => {
    setAuthorOpen(false);
    setDraft(selected?.name ?? '');
  };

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
        closeAuthorList();
        return;
      }
      if (!selected && !draft) return;
      e.preventDefault();
      clearAuthor();
      return;
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !authorOpen) {
      e.preventDefault();
      openAuthorList();
    }
    if (e.key === 'Enter' && !authorOpen && selected) {
      e.preventDefault();
      onStep(e.shiftKey ? -1 : 1);
    }
  };

  const keepFieldOpen = (event: { target: EventTarget | null; preventDefault: () => void }) => {
    if (fieldRef.current?.contains(event.target as Node)) event.preventDefault();
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <EditableShell className="relative flex h-7 min-w-0 w-72 max-w-full shrink items-stretch overflow-hidden">
        <DropdownMenu>
          <Hint
            label={mode === 'search' ? 'Search commits' : 'Find author'}
            triggerClassName="flex h-full shrink-0"
          >
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Find mode"
                className="inline-flex h-full items-center gap-0.5 border-r border-border-subtle px-1.5 text-faint hover:bg-surface-raised hover:text-foreground focus-visible:bg-plate focus-visible:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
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

        {mode === 'search' ? (
          <div className="relative min-w-0 flex-1">
            <Input
              ref={inputRef}
              value={draft}
              onChange={(e) => {
                draftSelection.current = useGraph.getState().selectionEpoch();
                setDraft(e.target.value);
              }}
              onKeyDown={onSearchKeyDown}
              placeholder="Search commits…"
              className={cn(
                'h-full min-w-0 w-full rounded-none border-0 bg-transparent pl-2 text-xs shadow-none focus-visible:ring-0',
                draft ? 'pr-7' : 'pr-2',
              )}
            />
            {draft && (
              <InputClearButton
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                onClick={() => {
                  setDraft('');
                  onQueryChange({ text: '', author: '' });
                  inputRef.current?.focus();
                }}
              />
            )}
          </div>
        ) : (
          <Popover
            open={authorOpen}
            onOpenChange={(next) => {
              if (next) setAuthorOpen(true);
              else closeAuthorList();
            }}
          >
            <Command shouldFilter={false} label="Authors" className="flex min-w-0 flex-1">
              <PopoverAnchor asChild>
                <div ref={fieldRef} className="flex min-w-0 flex-1">
                  <div className="relative min-w-0 flex-1">
                    <Command.Input
                      ref={inputRef}
                      data-escape-clear="off"
                      value={draft}
                      onValueChange={(value) => {
                        setDraft(value);
                        if (selected && value.trim() !== selected.name) {
                          setSelected(null);
                          onQueryChange({ text: '', author: '' });
                        }
                        setAuthorOpen(true);
                      }}
                      onFocus={() => setAuthorOpen(true)}
                      onKeyDown={onAuthorFieldKeyDown}
                      placeholder="Find author…"
                      className={cn(
                        'h-full min-w-0 w-full rounded-none border-0 bg-transparent pl-2 text-xs shadow-none outline-none focus-visible:ring-0',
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
                        aria-label="Clear author"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2"
                        onClick={clearAuthor}
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={authorOpen ? 'Close author list' : 'Open author list'}
                    aria-expanded={authorOpen}
                    className="inline-flex h-full w-7 shrink-0 items-center justify-center border-l border-border-subtle text-faint hover:bg-surface-raised hover:text-foreground focus-visible:bg-plate focus-visible:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                    onClick={() => {
                      if (authorOpen) closeAuthorList();
                      else openAuthorList();
                    }}
                  >
                    <ChevronDown
                      className={cn('size-3.5 transition-transform', authorOpen && 'rotate-180')}
                      aria-hidden
                    />
                  </button>
                </div>
              </PopoverAnchor>
              <PopoverContent
                align="start"
                side="bottom"
                className="p-[var(--menu-pad)]"
                onOpenAutoFocus={(event) => event.preventDefault()}
                onCloseAutoFocus={(event) => event.preventDefault()}
                onInteractOutside={keepFieldOpen}
                onFocusOutside={keepFieldOpen}
              >
                <ScrollView className="max-h-72">
                  <Command.List>
                    {filteredAuthors.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-menu-label">No authors</div>
                    ) : (
                      filteredAuthors.map((author) => (
                        <Command.Item
                          key={`${author.email}\0${author.name}`}
                          value={`${author.name} ${author.email}`}
                          onSelect={() => pickAuthor(author)}
                          className={menuItemClass}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-foreground">
                              {author.name}
                            </span>
                            <span className="block truncate text-faint">{author.email}</span>
                          </span>
                          <RelativeTime
                            time={author.lastCommitTime}
                            side="left"
                            className="shrink-0 text-faint"
                          />
                          {selected?.name === author.name && selected.email === author.email ? (
                            <Check className="shrink-0 text-primary" aria-hidden />
                          ) : null}
                        </Command.Item>
                      ))
                    )}
                  </Command.List>
                </ScrollView>
              </PopoverContent>
            </Command>
          </Popover>
        )}
      </EditableShell>

      {find &&
        (find.loading && find.matches.length === 0 ? (
          <Spinner className="size-3.5 text-faint" />
        ) : find.matches.length === 0 ? (
          <span className="text-xs text-danger">No matches</span>
        ) : (
          <Stepper
            noun="Match"
            axis="y"
            className="h-7"
            index={find.active}
            count={find.matches.length}
            truncated={find.truncated}
            wrap
            prevHint="Previous match (Shift+Enter)"
            nextHint="Next match (Enter)"
            onStep={onStep}
          />
        ))}
    </div>
  );
}
