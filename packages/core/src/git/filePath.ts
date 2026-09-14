/** Middle-ellipsis `text` to at most `maxLen` characters (including `...`). */
export function truncateMiddle(text: string, maxLen: number): string {
  if (maxLen <= 0) return '';
  if (text.length <= maxLen) return text;
  if (maxLen <= 3) return text.slice(0, maxLen);
  const keep = maxLen - 3;
  const head = Math.ceil(keep / 2);
  const tail = Math.floor(keep / 2);
  return `${text.slice(0, head)}...${text.slice(text.length - tail)}`;
}

/**
 * Ellipsis a basename while keeping the extension at the end.
 * `VeryLongComponentName.tsx` → `VeryLongComp...tsx`
 *
 * No usable extension (no dot, or leading-dot names like `.gitignore`) falls
 * back to {@link truncateMiddle}.
 */
export function truncateFilename(name: string, maxLen: number): string {
  if (maxLen <= 0) return '';
  if (name.length <= maxLen) return name;

  const dot = name.lastIndexOf('.');
  // dot <= 0: no ext, or ".gitignore" / "..." — treat whole string as stem.
  if (dot <= 0) return truncateMiddle(name, maxLen);

  const ext = name.slice(dot + 1); // "tsx" (no dot — avoids "....tsx")
  const dotted = name.slice(dot); // ".tsx"
  if (dotted.length >= maxLen) return name.slice(name.length - maxLen);

  // `{stem}...{ext}` e.g. VeryLongComp...tsx
  const stemBudget = maxLen - 3 - ext.length;
  if (stemBudget <= 0) {
    if (ext.length + 3 <= maxLen) return `...${ext}`;
    return name.slice(name.length - maxLen);
  }

  return `${name.slice(0, stemBudget)}...${ext}`;
}
