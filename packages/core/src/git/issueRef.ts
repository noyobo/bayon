export interface IssueRefPart {
  text: string;
  issue?: number;
}

const ISSUE_REF = /#(\d{1,7})\b/g;

export function splitIssueRefs(text: string): IssueRefPart[] {
  const parts: IssueRefPart[] = [];
  let last = 0;
  for (const match of text.matchAll(ISSUE_REF)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start) });
    const issue = Number(match[1]);
    parts.push(issue > 0 ? { text: match[0], issue } : { text: match[0] });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length > 0 ? parts : [{ text }];
}

/** Unique issue numbers, first-seen order. */
export function issueNumbers(...texts: (string | null | undefined)[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const text of texts) {
    if (!text) continue;
    for (const part of splitIssueRefs(text)) {
      if (part.issue != null && !seen.has(part.issue)) {
        seen.add(part.issue);
        out.push(part.issue);
      }
    }
  }
  return out;
}

/** Drop trailing conventional `(#N)` so a list row can pin those as chips. */
export function stripTrailingIssueParens(summary: string): string {
  return summary.replace(/(?:\s*\(#\d{1,7}\))+\s*$/g, '').trimEnd();
}
