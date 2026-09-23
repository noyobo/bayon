import { afterEach, describe, expect, it, mock } from 'bun:test';
import { cleanup, fireEvent, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { StickyListHeader } from '../../apps/desktop/src/components/StickyListHeader';
import {
  Button,
  DropdownMenuItem,
  EditableShell,
  Input,
  IslandPanel,
  PaneEmpty,
  PaneHeader,
  SearchInput,
  SplitButton,
  TabStrip,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ToggleButton,
} from '../../packages/design-system/src';

afterEach(cleanup);

describe('shared component behavior', () => {
  it('buttons are non-submitting by default and expose toggle state', () => {
    const submit = mock((event: Event) => event.preventDefault());
    const view = render(
      <form onSubmit={submit}>
        <Button>Save</Button>
        <ToggleButton aria-label="Pin" pressed />
      </form>,
    );

    fireEvent.click(view.getByRole('button', { name: 'Save' }));

    expect(submit).not.toHaveBeenCalled();
    expect(view.getByRole('button', { name: 'Pin' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('presents an empty pane with optional context and action', () => {
    const view = render(
      <PaneEmpty
        icon={<span data-testid="empty-icon">!</span>}
        title="Nothing selected"
        description="Choose a commit from the Graph."
        className="custom-empty"
      >
        <Button>Choose commit</Button>
      </PaneEmpty>,
    );

    expect(view.getByText('Nothing selected')).toBeVisible();
    expect(view.getByText('Choose a commit from the Graph.')).toBeVisible();
    expect(view.getByRole('button', { name: 'Choose commit' })).toBeEnabled();
    expect(view.getByTestId('empty-icon').parentElement).toHaveAttribute('aria-hidden');
    expect(view.getByText('Nothing selected').closest('.custom-empty')).not.toBeNull();
    expect(view.container.querySelector('svg')).toBeNull();
  });

  it('centers a column blank on the column without its own texture', () => {
    const plain = render(<PaneEmpty column icon={<span>!</span>} title="No commits yet" />);
    const column = plain.getByText('No commits yet').closest('.pointer-events-none');
    expect(column?.className).toContain('absolute');
    expect(column?.querySelector('svg')).toBeNull();
    expect(plain.getByText('No commits yet').closest('.min-h-40')).not.toBeNull();
  });

  it('keeps a sticky heading and its action independently accessible', () => {
    const view = render(
      <StickyListHeader action={<Button aria-label="Discard all">Discard</Button>}>
        Changes
      </StickyListHeader>,
    );

    expect(view.getByText('Changes')).toBeVisible();
    expect(view.getByRole('button', { name: 'Discard all' })).toBeEnabled();
  });

  it('forwards form control values, labels, and custom chrome', () => {
    const view = render(
      <EditableShell aria-label="Commit editor" className="custom-shell">
        <PaneHeader data-testid="header" className="custom-header">
          Message
        </PaneHeader>
        <Input aria-label="Summary" defaultValue="Fix clone" />
        <Textarea aria-label="Description" defaultValue="Details" />
      </EditableShell>,
    );

    expect(view.getByLabelText('Commit editor')).toHaveClass('custom-shell');
    expect(view.getByTestId('header')).toHaveClass('custom-header');
    expect(view.getByRole('textbox', { name: 'Summary' })).toHaveValue('Fix clone');
    expect(view.getByRole('textbox', { name: 'Description' })).toHaveValue('Details');
  });

  it('clears, closes, and refocuses a search field from public controls', () => {
    const close = mock(() => undefined);
    function SearchHarness() {
      const [value, setValue] = useState('branch');
      return (
        <SearchInput
          value={value}
          onChange={setValue}
          onClose={close}
          focusSeq={1}
          clearLabel="Clear branches"
          aria-label="Filter branches"
        />
      );
    }
    const view = render(<SearchHarness />);
    const input = view.getByRole('textbox', { name: 'Filter branches' });

    expect(input).toHaveFocus();
    fireEvent.click(view.getByRole('button', { name: 'Clear branches' }));
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('switches tab content through accessible tab controls', async () => {
    const user = userEvent.setup();
    const view = render(
      <Tabs defaultValue="changes">
        <TabsList aria-label="Repository view">
          <TabsTrigger value="changes">Changes</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="changes">Working copy</TabsContent>
        <TabsContent value="history">Commit history</TabsContent>
      </Tabs>,
    );

    await user.click(view.getByRole('tab', { name: 'History' }));
    expect(view.getByText('Commit history')).toBeVisible();
    expect(view.queryByText('Working copy')).toBeNull();
  });

  it('exposes island identity and label through the group boundary', () => {
    const view = render(
      <IslandPanel islandId="graph" label="Commit graph" className="custom-island">
        Graph content
      </IslandPanel>,
    );

    const island = view.getByRole('group', { name: 'Commit graph' });
    expect(island).toHaveAttribute('data-focus-region-id', 'graph');
    expect(island).toHaveClass('custom-island');
    expect(view.getByText('Graph content')).toBeVisible();
  });

  it('keeps split-button action and menu as separate controls', async () => {
    const user = userEvent.setup();
    const action = mock(() => undefined);
    const view = render(
      <SplitButton
        aria-label="Fetch"
        menuLabel="Fetch options"
        onClick={action}
        menu={<DropdownMenuItem>Fetch tags</DropdownMenuItem>}
      >
        Fetch
      </SplitButton>,
    );

    await user.click(view.getByRole('button', { name: 'Fetch' }));
    expect(action).toHaveBeenCalledTimes(1);

    await user.click(view.getByRole('button', { name: 'Fetch options' }));
    expect(await view.findByRole('menuitem', { name: 'Fetch tags' })).toBeVisible();
  });
});

describe('TabStrip behavior', () => {
  const items = [
    { id: 'graph', label: 'Graph' },
    { id: 'working-copy', label: 'Working copy' },
  ];

  it('selects tabs by pointer and focus', () => {
    const select = mock(() => undefined);
    const view = render(
      <TabStrip items={items} activeId="graph" onSelect={select} onClose={() => undefined} />,
    );

    const workingCopy = view.getByRole('tab', { name: 'Working copy' });
    fireEvent.click(workingCopy);
    fireEvent.focus(workingCopy);

    expect(select).toHaveBeenCalledWith('working-copy');
    expect(view.getByRole('tab', { name: 'Graph' })).toHaveAttribute('aria-selected', 'true');
    expect(workingCopy).toHaveAttribute('tabindex', '-1');
  });

  it('closes from the close button or Delete without selecting through the close click', () => {
    const select = mock(() => undefined);
    const close = mock(() => undefined);
    const view = render(
      <TabStrip items={items} activeId="graph" onSelect={select} onClose={close} />,
    );

    fireEvent.click(view.getByRole('button', { name: 'Close Working copy' }));
    expect(close).toHaveBeenCalledWith('working-copy');
    expect(select).not.toHaveBeenCalled();

    fireEvent.keyDown(view.getByRole('tab', { name: 'Graph' }), { key: 'Delete' });
    expect(close).toHaveBeenCalledWith('graph');
  });

  it('hides the close control and label on a pinned tab', () => {
    const menu = mock(() => undefined);
    const view = render(
      <TabStrip
        items={[
          { id: 'graph', label: 'Graph', icon: <span data-testid="pin-icon" />, pinned: true },
          { id: 'working-copy', label: 'Working copy' },
        ]}
        activeId="graph"
        onSelect={() => undefined}
        onClose={() => undefined}
        onContextMenu={menu}
      />,
    );

    expect(view.queryByRole('button', { name: 'Close Graph' })).toBeNull();
    expect(view.getByRole('tab', { name: 'Graph' })).toHaveAttribute('data-pinned');
    expect(view.getByTestId('pin-icon')).toBeVisible();
    expect(view.queryByText('Graph')).toBeNull();

    fireEvent.contextMenu(view.getByRole('tab', { name: 'Graph' }));
    expect(menu).toHaveBeenCalled();
  });
});
