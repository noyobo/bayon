import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import {
  DEMO_SUBMODULE_PATH,
  demoBinaryDiff,
  demoFileDiffFor,
} from '../../apps/desktop/src/core/demo';
import { DiffViewer } from '../../apps/desktop/src/features/diff/DiffViewer';
import {
  SubmoduleDiff,
  submoduleCommitEnds,
} from '../../apps/desktop/src/features/diff/SubmoduleDiff';

afterEach(cleanup);

describe('submodule and binary diffs', () => {
  it('draws a submodule card with both SHAs and Open submodule', () => {
    const diff = demoFileDiffFor(DEMO_SUBMODULE_PATH);
    expect(submoduleCommitEnds(diff)).toEqual({
      oldOid: 'a1b2c3d4e5f60718293a4b5c6d7e8f901234abcd',
      newOid: 'f0e1d2c3b4a5968778695a4b3c2d1e0f98765432',
    });
    const view = render(
      <SubmoduleDiff
        diff={diff}
        pointerChanged
        hasChanges
        url="https://example.com/libfoo"
        onOpen={() => undefined}
      />,
    );
    expect(view.getByText('a1b2c3d')).toBeTruthy();
    expect(view.getByText('f0e1d2c')).toBeTruthy();
    expect(view.getByRole('button', { name: 'Open submodule' })).toBeTruthy();
    expect(view.container.textContent).not.toContain('@@');
  });

  it('keeps a normal file as hunks', () => {
    const diff = demoFileDiffFor('lynx-miniapp/pages/home/index.js');
    expect(submoduleCommitEnds(diff)).toEqual({ oldOid: null, newOid: null });
    expect(diff.hunks.length).toBeGreaterThan(0);
    const scroll = document.createElement('div');
    Object.defineProperties(scroll, {
      clientWidth: { configurable: true, value: 880 },
      clientHeight: { configurable: true, value: 500 },
    });
    document.body.append(scroll);
    const view = render(<DiffViewer diff={diff} scrollRef={{ current: scroll }} />, {
      container: scroll,
    });
    expect(view.container.textContent).toContain('@@');
    expect(view.queryByRole('button', { name: 'Open submodule' })).toBeNull();
    scroll.remove();
  });

  it('offers Open file for a working-copy binary and not for history', () => {
    const working = render(<DiffViewer diff={demoBinaryDiff} onOpenBinary={() => undefined} />);
    expect(working.getByRole('button', { name: 'Open file' })).toBeTruthy();
    cleanup();
    const history = render(<DiffViewer diff={demoBinaryDiff} />);
    expect(history.queryByRole('button', { name: 'Open file' })).toBeNull();
    expect(history.getByText('There is no text diff for this file.')).toBeTruthy();
  });
});
