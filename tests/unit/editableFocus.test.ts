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
    expect(html).toContain('focus-within:border-primary/80');
    expect(html).toContain('focus-within:ring-primary/15');
  });

  it('draws focus frames on standalone fields', () => {
    const input = renderToStaticMarkup(createElement(Input, { 'aria-label': 'Name' }));
    const textarea = renderToStaticMarkup(createElement(Textarea, { 'aria-label': 'Description' }));

    expect(input).toContain('focus-visible:border-primary/80');
    expect(textarea).toContain('focus-visible:border-primary/80');
    expect(input).toContain('focus-visible:ring-4');
    expect(input).toContain('focus-visible:ring-primary/15');
  });

  it('keeps SearchInput as one native field focus target', () => {
    const html = renderToStaticMarkup(
      createElement(SearchInput, {
        value: '',
        onChange: () => undefined,
      }),
    );

    expect(html).not.toContain('data-island');
    expect(html).toContain('focus-visible:ring-primary/15');
  });
});
