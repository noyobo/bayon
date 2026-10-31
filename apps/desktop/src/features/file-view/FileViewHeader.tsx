import { Button, ContextMenu, cn, Hint, PaneHeader, Separator } from '@bayon/design-system';
import { ChevronRight, Eye, History, UserRoundSearch } from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import { FileMenuLabel } from '@/components/FileMenuLabel';
import { OpenInEditorButton } from '@/components/OpenInEditorButton';
import { FileActionsMenu } from '@/features/file-actions/FileActionsMenu';
import { isHtmlFile, openHtmlPreviewAction } from '@/features/file-actions/operations';
import { FileViewIdentity } from '@/features/file-view/FileViewIdentity';
import { useRepo } from '@/features/repository/store';
import { useSettings } from '@/features/settings/store';
import { useUi } from '@/features/ui/store';

/** Shared file identity and actions; collapse and stage controls remain independent. */
export function FileViewHeader({
  path,
  revision,
  description,
  kind = 'diff',
  mode,
  oid,
  canBlame = true,
  metadata,
  inclusion,
  collapse,
  onOpenFollow,
}: {
  path: string;
  revision?: string;
  mode?: 'Commit' | 'Range' | 'History' | 'Blame';
  description?: string;
  kind?: 'diff' | 'history' | 'blame';
  oid?: string;
  canBlame?: boolean;
  metadata?: ReactNode;
  inclusion?: ReactNode;
  collapse?: { closed: boolean; selected: boolean; onToggle: () => void };
  onOpenFollow?: (kind: 'history' | 'blame', rev?: string | null) => void;
}) {
  const repo = useRepo((s) => s.repo);
  const remotes = useRepo((s) => s.remotes);
  const externalEditor = useSettings((s) => s.externalEditor);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY });
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom });
  };
  const open = (kind: 'history' | 'blame', rev?: string | null) => {
    if (onOpenFollow) return onOpenFollow(kind, rev);
    const ui = useUi.getState();
    if (kind === 'history') ui.openFileHistory(path);
    else ui.openBlame(path, rev ?? null);
  };
  const identity = (
    <FileViewIdentity path={path} revision={revision} mode={mode} description={description} />
  );
  const contents = (
    <Fragment>
      {collapse ? (
        <button
          type="button"
          data-multi-header
          aria-expanded={!collapse.closed}
          aria-label={`${collapse.closed ? 'Expand' : 'Collapse'} ${path}`}
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch text-left"
          onClick={collapse.onToggle}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              'size-3.5 shrink-0 text-faint transition-transform',
              !collapse.closed && 'rotate-90',
            )}
          />
          {identity}
        </button>
      ) : (
        identity
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {metadata}
        {inclusion}
        <div
          role="group"
          aria-label={`File tools for ${path}`}
          className="flex shrink-0 items-center gap-1"
        >
          {kind !== 'history' && (
            <Hint label="File history">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="File history"
                onClick={() => open('history')}
              >
                <History className="size-3.5" />
              </Button>
            </Hint>
          )}
          {kind !== 'blame' && (
            <Hint
              label={!canBlame ? 'No commits to blame yet' : oid ? 'Blame at this commit' : 'Blame'}
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Blame"
                disabled={!canBlame}
                onClick={() => open('blame', oid ?? null)}
              >
                <UserRoundSearch className="size-3.5" />
              </Button>
            </Hint>
          )}
          {isHtmlFile(path) && (
            <Hint label="Preview HTML">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Preview HTML"
                onClick={() =>
                  openHtmlPreviewAction({
                    repoPath: repo?.path ?? '',
                    filePath: path,
                    source: `file-${kind}`,
                  })
                }
              >
                <Eye className="size-3.5" />
              </Button>
            </Hint>
          )}
          <OpenInEditorButton
            filePath={path}
            source={collapse ? 'multi-diff' : `file-${kind}`}
            leading={<Separator orientation="vertical" className="mx-1 h-4" />}
          />
        </div>
      </div>
    </Fragment>
  );
  const header = collapse ? (
    <div
      data-file-view-header
      onKeyDown={onKeyDown}
      onContextMenu={onContextMenu}
      className={cn(
        'flex items-center gap-2 px-3 py-1.5 transition-colors duration-150 motion-reduce:transition-none',
        collapse.selected ? 'bg-list-selected' : 'hover:bg-list-hover',
        !collapse.closed && 'border-b border-border-subtle',
      )}
    >
      {contents}
    </div>
  ) : (
    <PaneHeader
      data-file-view-header
      className="flex-wrap"
      onKeyDown={onKeyDown}
      onContextMenu={onContextMenu}
    >
      {contents}
    </PaneHeader>
  );
  return (
    <Fragment>
      {header}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <FileMenuLabel path={path} />
          <FileActionsMenu
            repoPath={repo?.path ?? ''}
            filePath={path}
            source="file-view-header"
            externalEditor={externalEditor}
            remotes={remotes}
            headBranch={repo?.headBranch ?? null}
            blameAtOid={oid}
            blameDisabled={!canBlame}
            onOpenHistory={() => open('history')}
            onOpenBlame={(rev) => open('blame', rev ?? null)}
          />
        </ContextMenu>
      )}
    </Fragment>
  );
}
