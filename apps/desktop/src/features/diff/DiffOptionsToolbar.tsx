import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Hint,
} from '@bayon/design-system';
import { SlidersHorizontal } from 'lucide-react';
import { useId } from 'react';
import { type DiffViewContext, diffViewChrome } from '@/features/file-view/fileViewContext';
import { useUi } from '@/features/ui/store';
import { DiffViewToggle } from './DiffViewToggle';

const STAGE_OFF = 'Line and hunk stage are off while whitespace is hidden.';

function optionNote(text: string) {
  return (
    <p className="max-w-56 px-2 pb-1.5 pt-1 text-[length:var(--menu-font)] leading-snug text-faint">
      {text}
    </p>
  );
}

/** Word diff, ignore whitespace, wrap, and whole file. One menu, one store. */
export function DiffViewOptions({
  wrapUnavailable,
  staging = false,
}: {
  wrapUnavailable: boolean;
  staging?: boolean;
}) {
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  const setIgnoreWhitespace = useUi((s) => s.setIgnoreWhitespace);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const stateId = useId();
  const active = wordDiff || ignoreWhitespace || (wrapLines && !wrapUnavailable) || fullFileDiff;
  const enabled = [
    wordDiff && 'Word diff',
    ignoreWhitespace && 'Whitespace hidden',
    wrapLines && (wrapUnavailable ? 'Wrapping unavailable' : 'Wrap long lines'),
    fullFileDiff ? 'Whole file' : 'Changes only',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <DropdownMenu>
      <span id={stateId} className="sr-only">
        View options: {enabled}
      </span>
      <Hint
        label={
          ignoreWhitespace && staging
            ? STAGE_OFF
            : enabled
              ? `View options: ${enabled}`
              : 'View options'
        }
      >
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="View options"
            aria-describedby={stateId}
            className={cn(active && 'text-button-toggle')}
          >
            <SlidersHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="start">
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={wordDiff}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={(v) => setWordDiff(v === true)}
        >
          Word diff
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={ignoreWhitespace}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={(v) => setIgnoreWhitespace(v === true)}
        >
          Ignore whitespace
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={wrapLines}
          onSelect={(event) => event.preventDefault()}
          disabled={wrapUnavailable}
          onCheckedChange={(v) => setWrapLines(v === true)}
        >
          Wrap long lines
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={fullFileDiff}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={(v) => setFullFileDiff(v === true)}
        >
          Show whole file
        </DropdownMenuCheckboxItem>
        {ignoreWhitespace && staging ? optionNote(STAGE_OFF) : null}
        {wrapUnavailable
          ? optionNote('Wrapping stays off for large files so scrolling stays smooth.')
          : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Split/inline stays a layout toggle. The reading options live in View options
 * so every diff view shares one set.
 */
export function DiffOptionsToolbar({
  wrapUnavailable,
  context,
}: {
  wrapUnavailable: boolean;
  context?: DiffViewContext;
}) {
  return (
    <div role="group" aria-label="Diff display" className="flex shrink-0 items-center gap-1">
      <DiffViewToggle />
      <DiffViewOptions
        wrapUnavailable={wrapUnavailable}
        staging={diffViewChrome(context?.purpose ?? 'review').staging}
      />
    </div>
  );
}
