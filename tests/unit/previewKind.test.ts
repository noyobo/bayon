import { describe, expect, it } from 'bun:test';
import {
  availablePreviewKinds,
  defaultFileViewKind,
  PREVIEW_KINDS,
  previewKindFor,
} from '@bayon/core';

describe('previewKindFor', () => {
  it('recognizes HTML in both spellings and ignores case', () => {
    expect(previewKindFor('index.html')).toBe('html');
    expect(previewKindFor('docs/guide.HTML')).toBe('html');
    expect(previewKindFor('legacy/page.htm')).toBe('html');
  });

  it('returns null for a source file, a directory-like path, or no extension', () => {
    expect(previewKindFor('src/App.tsx')).toBeNull();
    expect(previewKindFor('Makefile')).toBeNull();
    expect(previewKindFor('docs/.hidden')).toBeNull();
    expect(previewKindFor('docs/')).toBeNull();
  });

  it('recognizes Markdown in every spelling', () => {
    expect(previewKindFor('README.md')).toBe('markdown');
    expect(previewKindFor('docs/guide.markdown')).toBe('markdown');
    expect(previewKindFor('docs/CHANGELOG.MKD')).toBe('markdown');
  });

  it('does not offer a kind whose renderer is not shipped yet', () => {
    // CSV / JSON are on the roadmap: listed, but not available.
    expect(PREVIEW_KINDS.map((kind) => kind.id)).toContain('csv');
    expect(previewKindFor('data.csv')).toBeNull();
    expect(previewKindFor('config.json')).toBeNull();
  });

  it('only lists available kinds as choices', () => {
    expect(availablePreviewKinds().map((kind) => kind.id)).toEqual(['html', 'markdown']);
  });
});

describe('defaultFileViewKind', () => {
  it('opens a diff when the kind is not enabled', () => {
    expect(defaultFileViewKind('index.html', {})).toBe('diff');
    expect(defaultFileViewKind('index.html', { html: false })).toBe('diff');
  });

  it('opens a preview when the user enabled that kind', () => {
    expect(defaultFileViewKind('index.html', { html: true })).toBe('preview');
    expect(defaultFileViewKind('README.md', { markdown: true })).toBe('preview');
    expect(defaultFileViewKind('src/App.tsx', { html: true })).toBe('diff');
  });

  it('ignores an enabled kind that does not match the file', () => {
    expect(defaultFileViewKind('README.md', { html: true })).toBe('diff');
    expect(defaultFileViewKind('index.html', { markdown: true })).toBe('diff');
  });
});
