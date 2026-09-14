/** Strip trailing `Co-authored-by:` lines (Desktop `bodyNoCoAuthors`). */
export function bodyWithoutCoAuthors(body: string): string {
  const lines = body.replace(/\r\n/g, '\n').replace(/\n+$/g, '').split('\n');
  while (lines.length > 0 && /^Co-authored-by:\s/i.test(lines[lines.length - 1]!.trim())) {
    lines.pop();
  }
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') {
    lines.pop();
  }
  return lines.join('\n').trim();
}

/**
 * Desktop `getSquashedCommitDescription`: squashOnto body, then each other
 * commit as `summary\\n\\nbody` (without co-author trailers), joined by blank lines.
 */
export function getSquashedCommitDescription(
  commits: ReadonlyArray<{ summary: string; body: string }>,
  squashOnto: { summary: string; body: string },
): string {
  const commitMessages = commits.map((c) => {
    const body = bodyWithoutCoAuthors(c.body);
    const summary = c.summary.trim();
    return body ? `${summary}\n\n${body}` : summary;
  });

  return [bodyWithoutCoAuthors(squashOnto.body), ...commitMessages]
    .filter((d) => d.trim() !== '')
    .join('\n\n');
}
