import { expect, it } from 'bun:test';
import { demoFileDiff } from '../../apps/desktop/src/core/demo';
import { changeOffsets } from '../../apps/desktop/src/features/diff/interaction/diffReadingPosition';
import { changeBarBlocks } from '../../apps/desktop/src/features/diff/layout/changeBar';
import { buildRowLayout } from '../../apps/desktop/src/features/diff/layout/rowLayout';
import { diffRowHeight } from '../../apps/desktop/src/features/diff/layout/rowMetrics';
import {
  changeRegionsFromRows,
  flattenInlineDiff,
} from '../../apps/desktop/src/features/diff/model/flatDiff';

it('shares wrapped row coordinates between change bars and change navigation', () => {
  const rows = flattenInlineDiff(demoFileDiff);
  const layout = buildRowLayout(rows, (row) => (row.kind === 'line' ? 60 : diffRowHeight(row)));
  const blocks = changeBarBlocks(rows, 'inline', layout.heightOf);
  const regions = changeRegionsFromRows(rows);
  const offsets = changeOffsets(rows, layout.heightOf);
  expect(offsets).toEqual(regions.map((region) => layout.items[region.start].start));
  expect(blocks.map((block) => block.start)).toEqual(offsets);
  expect(layout.items[0].start).toBe(0);
  expect(layout.total).toBe(layout.items.at(-1)!.start + layout.items.at(-1)!.size);
  for (let index = 1; index < layout.items.length; index++) {
    const previous = layout.items[index - 1];
    expect(layout.items[index].start).toBe(previous.start + previous.size);
  }
});
