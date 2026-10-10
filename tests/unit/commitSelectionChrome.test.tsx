import { expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { ChangeBarBlocks } from '@/features/diff/render/diffChrome';
import { DiffGutter } from '@/features/diff/render/diffRow';

it('lets keyboard and pointer users toggle a named line choice', () => {
  const onToggle = mock(() => {});
  try {
    const view = render(
      <DiffGutter
        text="151"
        selection={{ checked: true, label: 'Exclude added line 151 from commit', onToggle }}
      />,
    );
    const button = view.getByRole('button', { name: 'Exclude added line 151 from commit' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  } finally {
    cleanup();
  }
});

it('shows partial hunk selection and dispatches the matching selection index', () => {
  const onToggle = mock(() => {});
  try {
    const view = render(
      <ChangeBarBlocks
        blocks={[{ start: 40, end: 80, hunkIndex: 2 }]}
        hunkStage={{ isStaged: () => false, isPartial: () => true, onToggle }}
      />,
    );
    const button = view.getByRole('button', { name: 'Include hunk in commit' });
    expect(button.getAttribute('aria-pressed')).toBe('mixed');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith(2);
  } finally {
    cleanup();
  }
});
