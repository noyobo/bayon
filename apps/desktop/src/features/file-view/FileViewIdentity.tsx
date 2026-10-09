import { cn, Hint } from '@bayon/design-system';
import { FileLabel } from '@/components/FileMenuLabel';
import { PathTip } from '@/components/FilePathLabel';

export function FileViewIdentity({
  path,
  mode,
  revision,
  description,
}: {
  path?: string;
  mode?: 'Commit' | 'Range' | 'History' | 'Blame';
  revision?: string;
  description?: string;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1',
        path && revision && 'min-w-[min(100%,var(--file-view-identity-min))]',
      )}
      data-file-view-identity
    >
      {path && (
        <PathTip
          path={path}
          side="left"
          triggerClassName="min-w-[min(100%,var(--file-view-path-min))] flex-1"
        >
          <FileLabel path={path} className="select-none" />
        </PathTip>
      )}
      {revision && (
        <Hint
          label={`${mode}${revision ? `: ${revision}` : ''}${description ? ` · ${description}` : ''}`}
        >
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
            <span className="truncate font-mono text-foreground">{revision}</span>
          </span>
        </Hint>
      )}
    </div>
  );
}
