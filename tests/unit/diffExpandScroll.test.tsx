import { expect, it } from 'bun:test';
import type { FileDiff } from '@bayon/core';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import {
  expandTextDiffHunk,
  expansionRows,
} from '../../apps/desktop/src/features/diff/model/textDiffExpansion';
import {
  VirtualInlineDiff,
  VirtualSplitDiff,
} from '../../apps/desktop/src/features/diff/render/VirtualDiff';

for (const mode of ['inline', 'split'] as const) {
  for (const withReadingKey of [true, false]) {
    it(`keeps the viewport on ${mode} expansion before the browser delivers its scroll event (reading key: ${withReadingKey})`, async () => {
      const root = document.createElement('div');
      // Tall enough that the trailing gap row paints: the inline painter is
      // virtualized, so a 100px harness never held the control it clicks.
      Object.defineProperties(root, { clientWidth: { value: 800 }, clientHeight: { value: 8000 } });
      root.scrollTo = ((options: ScrollToOptions) => {
        root.scrollTop = options.top ?? root.scrollTop;
      }) as typeof root.scrollTo;
      document.body.append(root);
      const text = Array.from({ length: 400 }, (_, i) => `const line${i + 1} = 1;`);
      const diff: FileDiff = {
        path: 'scroll.ts',
        oldPath: null,
        status: 'modified',
        additions: 1,
        deletions: 0,
        isBinary: false,
        isImage: false,
        hunks: [
          {
            header: '@@ -1,250 +1,250 @@',
            oldStart: 1,
            oldLines: 250,
            newStart: 1,
            newLines: 250,
            lines: text.slice(0, 250).map((content, i) => ({
              kind: 'context',
              oldLineNo: i + 1,
              newLineNo: i + 1,
              content,
            })),
          },
        ],
      };
      try {
        const View = mode === 'inline' ? VirtualInlineDiff : VirtualSplitDiff;
        const props = {
          scrollRef: { current: root },
          language: 'typescript',
          useWordDiff: false,
          readingKey: withReadingKey ? `expand-scroll-${mode}` : undefined,
        };
        function ExpandableDiff() {
          const [live, setLive] = useState(diff);
          return (
            <View
              {...props}
              diff={live}
              chrome={{ gaps: expansionRows(live, text.length), eof: false }}
              onExpand={(hunkIndex, kind) =>
                setLive(expandTextDiffHunk(live, hunkIndex, kind, text) ?? live)
              }
            />
          );
        }
        const view = render(<ExpandableDiff />, { container: root });
        await act(async () => {});
        expect(view.getByText('150 unmodified lines')).toBeDefined();
        // scrollTop changes immediately; native scroll notifications arrive asynchronously.
        root.scrollTop = 4900;
        fireEvent.click(view.getByRole('button', { name: 'Expand Down' }));
        await act(async () => {});
        expect(view.getByText('130 unmodified lines')).toBeDefined();
        expect(root.scrollTop).toBe(4900);
      } finally {
        cleanup();
        root.remove();
      }
    });
  }
}
