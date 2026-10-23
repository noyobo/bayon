import type { CommitInclusionState } from './commitMessage';
import type { DiffLine, FileDiff, FileStatus } from './types';

export type FileCommitSelection =
  | { kind: 'all' }
  | { kind: 'none' }
  | { kind: 'partial'; expectedLines: string[]; selectedLines: string[] };

export interface CommitSelectionFile {
  file: string;
  oldPath?: string | null;
  all: boolean;
  expectedLines: string[];
  selectedLines: string[];
}

/**
 * `all` — nothing has been narrowed yet, so an unrecorded path is included.
 * `picking` — the user narrowed the set, so an unrecorded path stays out.
 */
export type CommitMode = 'all' | 'picking';

/** What a path with no stored decision falls back to. */
export function missingCommitSelection(mode: CommitMode): FileCommitSelection {
  return mode === 'picking' ? { kind: 'none' } : { kind: 'all' };
}

/**
 * Widening a file back to `all` says nothing about intent — under `all` it was
 * already the default. Anything narrower is the user picking, and it sticks.
 */
export function nextCommitMode(mode: CommitMode, choice: FileCommitSelection): CommitMode {
  return choice.kind === 'all' ? mode : 'picking';
}

/**
 * Entering `picking` changes what an unrecorded path means, so the paths that
 * were already on screen — and already checked under `all` — have to become
 * explicit. Without this, narrowing one file would silently uncheck the rest.
 */
export function freezeCommitChoices(
  choices: Readonly<Record<string, FileCommitSelection>>,
  known: readonly string[],
): Record<string, FileCommitSelection> {
  const out: Record<string, FileCommitSelection> = { ...choices };
  for (const file of known) if (!(file in out)) out[file] = { kind: 'all' };
  return out;
}

export function commitLineKey(line: DiffLine): string {
  const number = line.kind === 'addition' ? line.newLineNo : line.oldLineNo;
  return `${line.kind}:${number ?? 0}:${line.content}`;
}

export function commitDiffLines(diff: FileDiff): string[] {
  return diff.hunks.flatMap((hunk) =>
    hunk.lines.filter((line) => line.kind !== 'context').map(commitLineKey),
  );
}

/** Discarding a modified line also restores its ordinal replacement partner. */
export function commitDiscardKeys(diff: FileDiff, selectedKey: string): string[] {
  for (const hunk of diff.hunks) {
    const at = hunk.lines.findIndex(
      (line) => line.kind !== 'context' && commitLineKey(line) === selectedKey,
    );
    if (at < 0) continue;
    let start = at;
    let end = at + 1;
    while (start > 0 && hunk.lines[start - 1]?.kind !== 'context') start--;
    while (end < hunk.lines.length && hunk.lines[end]?.kind !== 'context') end++;
    const group = hunk.lines.slice(start, end);
    const kind = hunk.lines[at]!.kind;
    const ordinal = group
      .filter((line) => line.kind === kind)
      .findIndex((line) => commitLineKey(line) === selectedKey);
    const partner = group.filter((line) => line.kind !== kind)[ordinal];
    return partner ? [selectedKey, commitLineKey(partner)] : [selectedKey];
  }
  return [];
}

export function fileCommitSelection(
  choices: Readonly<Record<string, FileCommitSelection>>,
  file: string,
  missing: FileCommitSelection = { kind: 'all' },
): FileCommitSelection {
  return choices[file] ?? missing;
}

export function commitSelectionState(selection: FileCommitSelection): CommitInclusionState {
  return selection.kind === 'all' ? true : selection.kind === 'none' ? false : 'indeterminate';
}

export function toggleCommitLines(
  current: FileCommitSelection,
  diff: FileDiff,
  keys: readonly string[],
  include?: boolean,
): FileCommitSelection {
  const expectedLines = commitDiffLines(diff);
  const valid = new Set(expectedLines);
  const selected = new Set(
    current.kind === 'all'
      ? expectedLines
      : current.kind === 'partial' &&
          JSON.stringify(current.expectedLines) === JSON.stringify(expectedLines)
        ? current.selectedLines
        : [],
  );
  const nextInclude = include ?? !keys.every((key) => selected.has(key));
  for (const key of keys) {
    if (!valid.has(key)) continue;
    if (nextInclude) selected.add(key);
    else selected.delete(key);
  }
  const selectedLines = expectedLines.filter((key) => selected.has(key));
  if (!selectedLines.length) return { kind: 'none' };
  if (selectedLines.length === expectedLines.length) return { kind: 'all' };
  return { kind: 'partial', expectedLines, selectedLines };
}

export function commitSelectionFiles(
  choices: Readonly<Record<string, FileCommitSelection>>,
  files: readonly FileStatus[],
  missing: FileCommitSelection = { kind: 'all' },
): CommitSelectionFile[] {
  return files.flatMap((file) => {
    if (file.staged === 'conflicted' || file.unstaged === 'conflicted') return [];
    const choice = fileCommitSelection(choices, file.path, missing);
    if (choice.kind === 'none') return [];
    return [
      {
        file: file.path,
        oldPath: file.origPath,
        all: choice.kind === 'all',
        expectedLines: choice.kind === 'partial' ? choice.expectedLines : [],
        selectedLines: choice.kind === 'partial' ? choice.selectedLines : [],
      },
    ];
  });
}

/** Demo counterpart of the engine's selected tree and the changes left after commit. */
export function partitionCommitDiff(
  diff: FileDiff,
  selection: CommitSelectionFile,
): { selected: FileDiff; remaining: FileDiff } {
  const selectedKeys = new Set(selection.all ? commitDiffLines(diff) : selection.selectedLines);
  let selectedShift = 0;
  const selectedHunks: FileDiff['hunks'] = [];
  const remainingHunks: FileDiff['hunks'] = [];
  for (const hunk of diff.hunks) {
    const picked: DiffLine[] = [];
    const remaining: DiffLine[] = [];
    const remainingStart = hunk.oldStart + selectedShift;
    let selectedNew = Math.max(1, hunk.oldStart + selectedShift);
    let remainingOld = Math.max(1, remainingStart);
    for (const line of hunk.lines) {
      const included = line.kind !== 'context' && selectedKeys.has(commitLineKey(line));
      if (line.kind === 'addition') {
        if (included) {
          picked.push({ ...line, newLineNo: selectedNew++ });
          remaining.push({ ...line, kind: 'context', oldLineNo: remainingOld++ });
          selectedShift++;
        } else remaining.push(line);
      } else if (line.kind === 'deletion') {
        if (included) {
          picked.push(line);
          selectedShift--;
        } else {
          picked.push({ ...line, kind: 'context', newLineNo: selectedNew++ });
          remaining.push({ ...line, oldLineNo: remainingOld++ });
        }
      } else {
        picked.push({ ...line, newLineNo: selectedNew++ });
        remaining.push({ ...line, oldLineNo: remainingOld++ });
      }
    }
    const make = (lines: DiffLine[], oldStart: number, newStart: number) => {
      const oldLines = lines.filter((line) => line.kind !== 'addition').length;
      const newLines = lines.filter((line) => line.kind !== 'deletion').length;
      oldStart = oldLines > 0 ? Math.max(1, oldStart) : oldStart;
      newStart = newLines > 0 ? Math.max(1, newStart) : newStart;
      return {
        header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
        oldStart,
        oldLines,
        newStart,
        newLines,
        lines,
      };
    };
    if (picked.some((line) => line.kind !== 'context'))
      selectedHunks.push(make(picked, hunk.oldStart, remainingStart));
    if (remaining.some((line) => line.kind !== 'context'))
      remainingHunks.push(make(remaining, remainingStart, hunk.newStart));
  }
  const withHunks = (hunks: FileDiff['hunks']) => ({
    ...diff,
    hunks,
    additions: hunks.flatMap((hunk) => hunk.lines).filter((line) => line.kind === 'addition')
      .length,
    deletions: hunks.flatMap((hunk) => hunk.lines).filter((line) => line.kind === 'deletion')
      .length,
  });
  return { selected: withHunks(selectedHunks), remaining: withHunks(remainingHunks) };
}

export function clearPartialCommitSelections(
  choices: Readonly<Record<string, FileCommitSelection>>,
): Record<string, FileCommitSelection> {
  return Object.fromEntries(
    Object.entries(choices).map(([file, choice]) => [
      file,
      choice.kind === 'partial' ? { kind: 'none' } : choice,
    ]),
  );
}
