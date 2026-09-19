import { Tag } from 'lucide-react';
import { IssueText } from './IssueText';

/** Commit message body. Lines that start with `- ` use a small tag mark. */
export function CommitBody({ text, issues }: { text: string; issues: number[] }) {
  const lines = text.split('\n');
  return (
    <div className="flex flex-col gap-0.5 text-muted">
      {lines.map((line, index) => {
        const bullet = line.match(/^\s*-\s+(.*)$/);
        if (bullet) {
          return (
            <div key={index} className="flex min-w-0 items-start gap-1">
              <Tag
                className="mt-[3px] size-2.5 shrink-0 text-faint"
                aria-hidden
                strokeWidth={2.25}
              />
              <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                <IssueText text={bullet[1]} issues={issues} />
              </span>
            </div>
          );
        }
        return (
          <p key={index} className="leading-snug [overflow-wrap:anywhere]">
            {line ? <IssueText text={line} issues={issues} /> : '\u00a0'}
          </p>
        );
      })}
    </div>
  );
}
