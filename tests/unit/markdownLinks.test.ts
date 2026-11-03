import { describe, expect, it } from 'bun:test';
import { headingSlug, markdownAssetUrl, markdownLink } from '@/features/file-view/markdownLinks';

/** Markdown URLs are untrusted input: the resolution must never leave the repo. */
describe('markdownLink', () => {
  it('opens a web URL as a web URL', () => {
    expect(markdownLink('https://example.com/x', 'docs')).toEqual({
      kind: 'web',
      url: 'https://example.com/x',
    });
    expect(markdownLink('mailto:a@b.c', '')).toEqual({ kind: 'web', url: 'mailto:a@b.c' });
    // Protocol-relative would otherwise become a file: URL.
    expect(markdownLink('//example.com/x', '')).toEqual({
      kind: 'web',
      url: 'https://example.com/x',
    });
  });

  it('reads an in-document link as an anchor', () => {
    expect(markdownLink('#Installing', 'docs')).toEqual({ kind: 'anchor', id: 'Installing' });
  });

  it('joins a relative path onto the document directory', () => {
    expect(markdownLink('assets/layers.png', 'docs')).toEqual({
      kind: 'asset',
      path: 'docs/assets/layers.png',
    });
    expect(markdownLink('./guide.md', '')).toEqual({ kind: 'asset', path: 'guide.md' });
    // A root-relative URL is read from the root, not from the document.
    expect(markdownLink('/docs/guide.md', 'docs')).toEqual({
      kind: 'asset',
      path: 'docs/guide.md',
    });
  });

  it('drops the query and hash from an asset path', () => {
    expect(markdownLink('layers.png?w=200#top', 'docs')).toEqual({
      kind: 'asset',
      path: 'docs/layers.png',
    });
  });

  it('refuses a path that escapes the repository', () => {
    expect(markdownLink('../../etc/passwd', 'docs')).toEqual({
      kind: 'unknown',
      raw: '../../etc/passwd',
    });
    expect(markdownLink('', 'docs')).toEqual({ kind: 'unknown', raw: '' });
  });
});

describe('markdownAssetUrl', () => {
  it('encodes each segment and keeps the separators', () => {
    expect(markdownAssetUrl('docs/assets/layers.png')).toBe(
      'bayon-html://localhost/docs/assets/layers.png',
    );
    expect(markdownAssetUrl('docs/my layers.png')).toBe(
      'bayon-html://localhost/docs/my%20layers.png',
    );
  });
});

describe('headingSlug', () => {
  it('matches the ids GitHub generates', () => {
    expect(headingSlug('Boot path')).toBe('boot-path');
    expect(headingSlug('Reading a file')).toBe('reading-a-file');
    expect(headingSlug('`previewKindFor` & friends')).toBe('previewkindfor-friends');
  });
});
