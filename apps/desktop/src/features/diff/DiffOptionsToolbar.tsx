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

const STAGE_OFF =
  'Line and hunk selection is off while whitespace is hidden. Changing this option clears partial selections.';
const WORD_OFF = 'Word diff has nothing to compare in an added or deleted file.';

function optionNote(text: string) {
  return (
    <p className="max-w-56 px-2 pb-1.5 pt-1 text-[length:var(--menu-font)] leading-snug text-faint">
      {text}
    </p>
  );
}

/** Code paint, whitespace comparison, wrap, and whole file. One menu, one store. */
export function DiffViewOptions({
  wrapUnavailable,
  wordDiffUnavailable = false,
  staging = false,
}: {
  wrapUnavailable: boolean;
  /** The file has one side only, so there is no counterpart line to compare. */
  wordDiffUnavailable?: boolean;
  staging?: boolean;
}) {
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const showWhitespace = useUi((s) => s.showWhitespace);
  const setShowWhitespace = useUi((s) => s.setShowWhitespace);
  const ignoreWhitespace = useUi((s) => (staging ? s.ignoreWhitespaceWorking : s.ignoreWhitespace));
  const setIgnoreWhitespace = useUi((s) =>
    staging ? s.setIgnoreWhitespaceWorking : s.setIgnoreWhitespace,
  );
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  const fullFileDiff = useUi((s) => s.fullFileDiff);
  const setFullFileDiff = useUi((s) => s.setFullFileDiff);
  const stateId = useId();
  const wordOn = wordDiff && !wordDiffUnavailable;
  const active =
    wordOn || showWhitespace || ignoreWhitespace || (wrapLines && !wrapUnavailable) || fullFileDiff;
  const enabled = [
    wordDiff && (wordDiffUnavailable ? 'Word diff unavailable' : 'Word diff'),
    showWhitespace && 'Show whitespace',
    ignoreWhitespace && 'Whitespace ignored',
    wrapLines && (wrapUnavailable ? 'Wrapping unavailable' : 'Wrap long lines'),
    fullFileDiff ? 'Whole file' : 'Unchanged regions hidden',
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
          disabled={wordDiffUnavailable}
          onCheckedChange={(v) => setWordDiff(v === true)}
        >
          Word diff
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={showWhitespace}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={(v) => setShowWhitespace(v === true)}
        >
          Show whitespace
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          indicator="checkbox"
          className="gap-2"
          checked={ignoreWhitespace === true}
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
          checked={!fullFileDiff}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={(v) => setFullFileDiff(v !== true)}
        >
          Hide unchanged regions
        </DropdownMenuCheckboxItem>
        {ignoreWhitespace && staging ? optionNote(STAGE_OFF) : null}
        {wordDiffUnavailable ? optionNote(WORD_OFF) : null}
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
  wordDiffUnavailable = false,
  context,
}: {
  wrapUnavailable: boolean;
  wordDiffUnavailable?: boolean;
  context?: DiffViewContext;
}) {
  return (
    <div role="group" aria-label="Diff display" className="flex shrink-0 items-center gap-1">
      <DiffViewToggle />
      <DiffViewOptions
        wrapUnavailable={wrapUnavailable}
        wordDiffUnavailable={wordDiffUnavailable}
        staging={diffViewChrome(context?.purpose ?? 'review').staging}
      />
    </div>
  );
}
