import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EditableShell,
  Input,
  SearchInput,
  Textarea,
} from '../../packages/design-system/src';

describe('editable focus interface', () => {
  it('marks a compound shell as one island-editable item', () => {
    const html = renderToStaticMarkup(
      createElement(
        EditableShell,
        { 'aria-label': 'Commit message' },
        createElement('input'),
        createElement('textarea'),
      ),
    );

    expect(html).toContain('data-island-nav-item="true"');
    expect(html).toContain('data-island-interactive="true"');
    expect(html).toContain('data-island-editable-frame="true"');
    expect(html.match(/data-island-editable-frame/g)).toHaveLength(1);
    expect(html).toContain('focus-within:border-primary/80');
    expect(html).toContain('focus-within:ring-primary/15');
  });

  it('marks standalone fields as their own frame adapters', () => {
    const input = renderToStaticMarkup(createElement(Input, { 'aria-label': 'Name' }));
    const textarea = renderToStaticMarkup(createElement(Textarea, { 'aria-label': 'Description' }));

    expect(input).toContain('data-island-editable-frame="true"');
    expect(textarea).toContain('data-island-editable-frame="true"');
    expect(input).toContain('focus-visible:border-primary/80');
    expect(input).toContain('focus-visible:ring-4');
    expect(input).toContain('focus-visible:ring-primary/15');
  });

  it('keeps SearchInput as one navigation item with one field frame', () => {
    const html = renderToStaticMarkup(
      createElement(SearchInput, {
        value: '',
        onChange: () => undefined,
      }),
    );

    expect(html).toContain('data-island-nav-item="true"');
    expect(html).toContain('data-island-interactive="true"');
    expect(html.match(/data-island-editable-frame/g)).toHaveLength(1);
  });
});
