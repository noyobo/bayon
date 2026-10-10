import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { wrappedFlatRowHeight } from '../../apps/desktop/src/features/diff/layout/diffMeasure';
import type { ExpansionKind } from '../../apps/desktop/src/features/diff/model/textDiffExpansion';
import {
  bindExpand,
  DiffChromeBar,
  DiffHunkHeaderText,
  UnmodifiedCaption,
} from '../../apps/desktop/src/features/diff/render/diffChrome';

afterEach(cleanup);

describe('GitHub Desktop diff expansion layout', () => {
  for (const split of [false, true]) {
    it(`keeps directional controls with the hunk header in ${split ? 'split' : 'inline'}`, () => {
      const calls: [number, ExpansionKind, boolean?][] = [];
      const view = render(
        <DiffChromeBar
          split={split}
          hunkIndex={2}
          buttons={['down', 'up']}
          hidden={128}
          onExpand={bindExpand((...args) => calls.push(args), true)}
        >
          <DiffHunkHeaderText header="@@ -40,3 +40,3 @@" />
        </DiffChromeBar>,
      );
      const controls = view.getAllByRole('button');
      expect(controls.map((control) => control.getAttribute('aria-label'))).toEqual([
        'Expand Down',
        'Expand Up',
      ]);
      expect(view.getByText('@@ -40,3 +40,3 @@')).toBeDefined();
      expect(view.queryByRole('button', { name: 'Expand All' })).toBeNull();
      fireEvent.click(controls[0]);
      fireEvent.click(controls[1]);
      expect(calls).toEqual([
        [1, 'down', true],
        [2, 'up', true],
      ]);
    });
  }
  it('uses Expand All only for a short inter-hunk gap', () => {
    const calls: ExpansionKind[] = [];
    const view = render(
      <DiffChromeBar
        split={false}
        buttons={['all']}
        hidden={12}
        onExpand={(_, kind) => calls.push(kind)}
      />,
    );
    expect(view.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(view.getByRole('button', { name: 'Expand All' }));
    expect(calls).toEqual(['all-up']);
  });
  it('retains the available direction and trailing context caption at file edges', () => {
    const props = { split: true, hidden: 7, onExpand: () => {} };
    const view = render(<DiffChromeBar {...props} buttons={['up']} />);
    expect(view.getByRole('button', { name: 'Expand Up' })).toBeDefined();
    expect(view.queryByRole('button', { name: 'Expand Down' })).toBeNull();
    view.rerender(
      <DiffChromeBar {...props} buttons={['down']}>
        <UnmodifiedCaption hidden={7} />
      </DiffChromeBar>,
    );
    expect(view.queryByRole('button', { name: 'Expand Up' })).toBeNull();
    expect(view.getByRole('button', { name: 'Expand Down' })).toBeDefined();
    expect(view.getByText('7 unmodified lines')).toBeDefined();
  });
  it('reserves two full rows for stacked controls with wrapping enabled', () => {
    expect(
      wrappedFlatRowHeight(
        { kind: 'header', hunkIndex: 1, header: '@@', buttons: ['down', 'up'] },
        80,
      ),
    ).toBe(40);
    expect(
      wrappedFlatRowHeight({ kind: 'header', hunkIndex: 1, header: '@@', buttons: ['all'] }, 80),
    ).toBe(20);
  });
});
