import { afterEach, describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { useSettings } from '../../apps/desktop/src/features/settings/store';
import { ThemeDots, ThemeModePicker } from '../../apps/desktop/src/features/settings/ThemeDots';

const initial = useSettings.getState();

afterEach(() => {
  cleanup();
  useSettings.setState(initial);
});

describe('Theme appearance', () => {
  it('switches directly from System to either side and keeps the selected palette', () => {
    useSettings.setState({ theme: 'github-light', themePairId: 'github', followSystem: true });
    const view = render(
      createElement('div', null, createElement(ThemeModePicker), createElement(ThemeDots)),
    );
    const radio = (name: string) => view.getByRole('radio', { name }) as HTMLInputElement;
    expect(radio('System').checked).toBe(true);
    expect(radio('Light').checked).toBe(false);
    fireEvent.click(radio('Dark'));
    expect(useSettings.getState()).toMatchObject({ theme: 'github-dark', followSystem: false });
    fireEvent.click(radio('Theme: Xcode'));
    expect(useSettings.getState().theme).toBe('xcode-dark');
    fireEvent.click(radio('System'));
    expect(useSettings.getState()).toMatchObject({ followSystem: true, themePairId: 'xcode' });
    fireEvent.click(radio('Light'));
    expect(useSettings.getState()).toMatchObject({ theme: 'xcode-light', followSystem: false });
  });

  it('uses the newly selected palette even before system appearance finishes resolving', () => {
    useSettings.setState({ theme: 'github-light', themePairId: 'vscode', followSystem: true });
    const view = render(createElement(ThemeModePicker));
    fireEvent.click(view.getByRole('radio', { name: 'Dark' }));
    expect(useSettings.getState().theme).toBe('vscode-dark');
  });
});
