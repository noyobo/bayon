import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EditableShell, Input, SearchInput, Textarea } from '../../packages/design-system/src';

describe('editable focus interface', () => {
  it('draws one focus frame around a compound editor', () => {
    const html = renderToStaticMarkup(
      createElement(
        EditableShell,
        { 'aria-label': 'Commit message' },
        createElement('input'),
        createElement('textarea'),
      ),
    );

    expect(html).not.toContain('data-island');
    expect(html).toContain('focus-within:border-field-focus-border');
    expect(html).toContain('focus-within:ring-field-focus');
  });

  it('draws focus frames on standalone fields', () => {
    const input = renderToStaticMarkup(createElement(Input, { 'aria-label': 'Name' }));
    const textarea = renderToStaticMarkup(createElement(Textarea, { 'aria-label': 'Description' }));

    expect(input).toContain('border-field ');
    expect(input).toContain('border-field-border');
    expect(input).toContain('focus-visible:border-field-focus-border');
    expect(textarea).toContain('border-field ');
    expect(textarea).toContain('focus-visible:border-field-focus-border');
    expect(input).toContain('focus-visible:ring-[length:var(--focus-ring-width)]');
    expect(input).toContain('focus-visible:ring-field-focus');
  });

  it('keeps SearchInput as one native field focus target', () => {
    const html = renderToStaticMarkup(
      createElement(SearchInput, {
        value: '',
        onChange: () => undefined,
      }),
    );

    expect(html).not.toContain('data-island');
    expect(html).toContain('focus-visible:ring-field-focus');
  });
});
