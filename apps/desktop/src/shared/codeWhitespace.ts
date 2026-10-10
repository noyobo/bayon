/** Decorate escaped highlighter HTML without changing source text or token boundaries. */
export function codeWhitespaceHtml(html: string, visible = true): string {
  if (!visible) return html;
  return html.replace(/<[^>]*>|[ \t]/g, (part) => {
    if (part === ' ') return '<span class="code-space"> </span>';
    if (part === '\t') return '<span class="code-tab">\t</span>';
    return part;
  });
}
