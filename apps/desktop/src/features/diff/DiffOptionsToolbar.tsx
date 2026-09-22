import { Hint, ToggleButton } from '@bayon/design-system';
import { WholeWord, WrapText } from 'lucide-react';
import { useUi } from '@/features/ui/store';
import { DiffIgnoreWhitespaceToggle, DiffViewToggle } from './DiffViewToggle';

/**
 * The shared diff-reading options — view (split/inline), ignore whitespace, word
 * diff, wrap. One strip so the single-file and multi-file toolbars can't drift
 * apart. Reads its state straight from the UI store; callers only pass whether
 * wrap is unavailable for the file in view (large files opt out to stay smooth).
 */
export function DiffOptionsToolbar({ wrapUnavailable }: { wrapUnavailable: boolean }) {
  const wordDiff = useUi((s) => s.wordDiff);
  const setWordDiff = useUi((s) => s.setWordDiff);
  const wrapLines = useUi((s) => s.wrapLines);
  const setWrapLines = useUi((s) => s.setWrapLines);
  return (
    <>
      <DiffViewToggle />
      <DiffIgnoreWhitespaceToggle />
      <Hint label={wordDiff ? 'Word diff on' : 'Word diff off'}>
        <ToggleButton
          pressed={wordDiff}
          aria-label="Toggle word diff"
          onClick={() => setWordDiff(!wordDiff)}
        >
          <WholeWord className="size-3.5" />
        </ToggleButton>
      </Hint>
      <Hint
        label={
          wrapUnavailable
            ? 'Wrapping is off for large files to keep scrolling smooth'
            : wrapLines
              ? 'Lines wrapped — click for horizontal scroll'
              : 'Wrap long lines'
        }
      >
        <ToggleButton
          pressed={wrapLines}
          aria-label="Toggle line wrapping"
          disabled={wrapUnavailable}
          onClick={() => setWrapLines(!wrapLines)}
        >
          <WrapText className="size-3.5" />
        </ToggleButton>
      </Hint>
    </>
  );
}
