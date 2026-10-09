import {
  Badge,
  Button,
  cn,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Hint,
} from '@bayon/design-system';
import { FileText, SlidersHorizontal, Space, WholeWord, WrapText } from 'lucide-react';
import { Fragment } from 'react';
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
  const active = wordDiff || ignoreWhitespace || wrapLines || fullFileDiff;
  const enabled = [
    wordDiff && 'Word diff',
    ignoreWhitespace && 'Whitespace hidden',
    wrapLines && 'Wrap long lines',
    fullFileDiff && 'Whole file',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <DropdownMenu>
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
          <Button variant="ghost" size="icon-sm" aria-label="View options">
            <SlidersHorizontal className={cn('size-3.5', active && 'text-primary')} />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="start">
        <DropdownMenuCheckboxItem
          className="gap-2"
          checked={wordDiff}
          onCheckedChange={(v) => setWordDiff(v === true)}
        >
          <WholeWord className="size-4" /> Word diff
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          className="gap-2"
          checked={ignoreWhitespace}
          onCheckedChange={(v) => setIgnoreWhitespace(v === true)}
        >
          <Space className="size-4" /> Ignore whitespace
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          className="gap-2"
          checked={wrapLines}
          disabled={wrapUnavailable}
          onCheckedChange={(v) => setWrapLines(v === true)}
        >
          <WrapText className="size-4" /> Wrap long lines
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          className="gap-2"
          checked={fullFileDiff}
          onCheckedChange={(v) => setFullFileDiff(v === true)}
        >
          <FileText className="size-4" /> Show whole file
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
  const ignoreWhitespace = useUi((s) => s.ignoreWhitespace);
  return (
    <Fragment>
      <DiffViewToggle />
      <DiffViewOptions
        wrapUnavailable={wrapUnavailable}
        staging={diffViewChrome(context?.purpose ?? 'review').staging}
      />
      {ignoreWhitespace && <Badge tone="info">Whitespace hidden</Badge>}
    </Fragment>
  );
}
