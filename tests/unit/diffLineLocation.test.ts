import { describe, expect, it } from 'bun:test';
import type { MouseEvent } from 'react';
import {
  DEMO_RENAME_OLD_PATH,
  DEMO_RENAME_PATH,
  demoFileDiffFor,
  demoFileHistory,
} from '../../apps/desktop/src/core/demo';
import { diffLineLocation } from '../../apps/desktop/src/features/diff/interaction/diffLineLocation';
import {
  lineLocation,
  sourceColumn,
} from '../../apps/desktop/src/features/diff/model/lineLocation';

describe('copy location from a diff line', () => {
  const working = demoFileDiffFor(DEMO_RENAME_PATH);
  const revision = demoFileHistory(DEMO_RENAME_PATH).commits.find((commit) =>
    commit.summary.startsWith('refactor(graph): rename'),
  )!;
  const history = demoFileDiffFor(DEMO_RENAME_PATH, false, revision.oid);

  for (const [surface, file] of [
    ['Diff', working],
    ['File History', history],
  ] as const) {
    it(`uses the correct path and line in ${surface} for both layouts`, () => {
      const lines = file.hunks.flatMap((hunk) => hunk.lines);
      const deletion = lines.find((line) => line.kind === 'deletion')!;
      const addition = lines.find((line) => line.kind === 'addition')!;
      const context = lines.find((line) => line.content.includes('return <VirtualList'))!;

      expect(lineLocation(file, deletion)).toBe(`${DEMO_RENAME_OLD_PATH}:2`);
      expect(lineLocation(file, addition, undefined, 5)).toBe(`${DEMO_RENAME_PATH}:2:5`);
      expect(lineLocation(file, deletion, 'new')).toBeNull();
      expect(lineLocation(file, context, 'old', 3)).toBe(`${DEMO_RENAME_OLD_PATH}:3:3`);
      expect(lineLocation(file, context, 'new', 3)).toBe(`${DEMO_RENAME_PATH}:4:3`);
      expect(lineLocation(file, context)).toBe(`${DEMO_RENAME_PATH}:4`);
    });
  }

  it('maps UTF-16 offsets to source columns, including a window starting within a surrogate pair', () => {
    expect(sourceColumn('a\t😀z', 0, 2)).toBe(3);
    expect(sourceColumn('a\t😀z', 3, 0)).toBe(3);
    expect(sourceColumn('a\t😀z', 4, 0)).toBe(4);
    expect(sourceColumn('a\t😀z', 0, 5)).toBeNull();
    expect(sourceColumn('a\t😀z', 0, null)).toBeNull();
    expect(sourceColumn('', 0, 0)).toBeNull();
  });

  it('uses the character under the pointer across syntax tokens and ignores padding and clip hints', () => {
    // A live document: happy-dom only computes Range text inside one.
    const doc = document;
    const row = doc.createElement('div');
    row.dataset.charStart = '3';
    row.innerHTML =
      '<span data-diff-source><b>d</b><i>e</i><span data-diff-clip-hint>more</span></span>';
    doc.body.append(row);
    const bold = row.querySelector('b')!;
    const italic = row.querySelector('i')!;
    const hint = row.querySelector('[data-diff-clip-hint]')!;
    // Caret snaps to the start of the next token when the pointer is at a boundary.
    Object.defineProperty(doc, 'caretPositionFromPoint', {
      value: () => ({ offsetNode: italic.firstChild, offset: 0 }),
    });
    const createRange = doc.createRange.bind(doc);
    Object.defineProperty(doc, 'createRange', {
      value: () => {
        const range = createRange();
        Object.defineProperty(range, 'getClientRects', {
          value: () => {
            const left = range.startContainer === bold.firstChild ? 0 : 10;
            return [{ left, right: left + 10, top: 20, bottom: 30 }];
          },
        });
        return range;
      },
    });
    const info = {
      line: { kind: 'addition' as const, content: 'abcde', oldLineNo: null, newLineNo: 10 },
    };
    const click = (target: Element, clientX: number, clientY: number) =>
      ({ target, currentTarget: row, clientX, clientY }) as unknown as MouseEvent;

    expect(diffLineLocation(click(bold, 9, 25), info, working)).toBe(`${working.path}:10:4`);
    expect(diffLineLocation(click(italic, 13, 25), info, working)).toBe(`${working.path}:10:5`);
    expect(diffLineLocation(click(italic, 13, 32), info, working)).toBe(`${working.path}:10`);
    expect(diffLineLocation(click(row, 25, 25), info, working)).toBe(`${working.path}:10`);
    expect(diffLineLocation(click(hint, 25, 25), info, working)).toBe(`${working.path}:10`);
  });
});
