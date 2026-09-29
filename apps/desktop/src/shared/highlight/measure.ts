export const MAX_HIGHLIGHT_LENGTH = 5000;

/**
 * TextMate lines between this and `MAX_HIGHLIGHT_LENGTH` are shown as plain text.
 * On the Yarn bundle, lines longer than this were the multi-hundred-millisecond ones.
 */
export const MAX_TOKEN_LENGTH = 800;

export function displayLineContent(content: string): string {
  return content.length > MAX_HIGHLIGHT_LENGTH ? content.slice(0, MAX_HIGHLIGHT_LENGTH) : content;
}

/** Mono cell width used to window long lines to the visible viewport (WebKit). */
export const MONO_CHAR_W = 7.3;

export function windowedLineSpan(
  content: string,
  scrollX: number,
  viewportW: number,
  charW = MONO_CHAR_W,
): { start: number; end: number } {
  const shown = displayLineContent(content);
  const width = viewportW > 0 ? viewportW : 960;
  const start = Math.max(0, Math.floor(Math.max(0, scrollX) / charW));
  const count = Math.ceil(width / charW) + 4;
  return { start, end: Math.min(shown.length, start + count) };
}

export function windowedLineContent(
  content: string,
  scrollX: number,
  viewportW: number,
  charW = MONO_CHAR_W,
): string {
  const shown = displayLineContent(content);
  const { start, end } = windowedLineSpan(content, scrollX, viewportW, charW);
  if (start === 0 && end >= shown.length) return shown;
  return shown.slice(start, end);
}

/** Walking a longer file to recover comment or embed state costs more than it saves. */
export const COMMENT_STATE_LINE_CAP = 8000;
